import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { gsap } from 'gsap';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

let scene, camera, renderer, controls, toilet, beets = [];
const clock = new THREE.Clock();
const textureLoader = new THREE.TextureLoader();

// Audio and beat detection variables
let audioContext, audioSource, analyser;
let beatCutOff = 200; // Threshold for beat detection
let beatTime = 0; // Timestamp of the last beat
const BPM = 86;
const BEAT_INTERVAL = 60 / BPM; // Time between beats in seconds

// Subtitles
let subtitles = [];
let audioStartTime = 0;
let subtitleElement;

// Particle explosion variables
let particles;
const PARTICLE_COUNT = 200; // Increased for more impressive explosions
let particleCursor = 0;

function init() {
    // Scene
    scene = new THREE.Scene();
    const loader = new THREE.TextureLoader();
    loader.load('background.png', (texture) => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        scene.background = texture;
        scene.environment = texture;
    });

    // Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.z = 50;
    camera.position.y = 10;

    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap; // Softer shadows
    renderer.toneMapping = THREE.ACESFilmicToneMapping; // For more realistic lighting
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    document.body.appendChild(renderer.domElement);

    // Controls
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.enabled = false; // Disable until user clicks, then managed by cutscenes

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 2);
    directionalLight.position.set(5, 10, 7.5);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 50;
    directionalLight.shadow.camera.left = -30;
    directionalLight.shadow.camera.right = 30;
    directionalLight.shadow.camera.top = 30;
    directionalLight.shadow.camera.bottom = -30;
    scene.add(directionalLight);
    
    // Create Objects
    toilet = createToilet();
    toilet.position.y = 8; // Lowered a bit to accommodate stems
    scene.add(toilet);

    createBeets(60);
    createParticles();

    // Event Listeners
    window.addEventListener('resize', onWindowResize);
    document.getElementById('info').addEventListener('click', startExperience, { once: true });
    subtitleElement = document.getElementById('subtitles');
}

function createToilet() {
    const toiletGroup = new THREE.Group();
    const porcelainTexture = textureLoader.load('porcelain_texture.png');
    porcelainTexture.wrapS = porcelainTexture.wrapT = THREE.RepeatWrapping;
    const waterNormalMap = textureLoader.load('water_normal_map.png');
    waterNormalMap.wrapS = waterNormalMap.wrapT = THREE.RepeatWrapping;

    const whiteMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffffff, 
        map: porcelainTexture,
        roughness: 0.1, 
        metalness: 0.1,
    });

    // Base
    const baseGeo = new THREE.CapsuleGeometry(2, 2.5, 4, 16);
    const base = new THREE.Mesh(baseGeo, whiteMaterial);
    base.position.y = -2;
    base.rotation.x = Math.PI / 2;
    toiletGroup.add(base);

    // Bowl
    const bowlGeo = new THREE.TorusGeometry(1.5, 0.8, 16, 32);
    const bowl = new THREE.Mesh(bowlGeo, whiteMaterial);
    bowl.position.y = -0.5;
    bowl.rotation.x = Math.PI / 2;
    toiletGroup.add(bowl);
    
    // Water
    const waterGeo = new THREE.CylinderGeometry(1.4, 1.4, 0.2, 32);
    const waterMaterial = new THREE.MeshStandardMaterial({
        color: 0x5fa8d3,
        roughness: 0.1,
        metalness: 0,
        transmission: 0.95,
        transparent: true,
        thickness: 0.5,
        normalMap: waterNormalMap,
        normalScale: new THREE.Vector2(0.3, 0.3),
    });
    const water = new THREE.Mesh(waterGeo, waterMaterial);
    water.position.y = -0.5;
    toiletGroup.add(water);

    // Tank
    const tankGeo = new RoundedBoxGeometry(4, 4, 1.5, 6, 0.2);
    const tank = new THREE.Mesh(tankGeo, whiteMaterial);
    tank.position.set(0, 2, -1.75);
    toiletGroup.add(tank);

    // Lid
    const lidGeo = new RoundedBoxGeometry(4.1, 0.5, 1.6, 6, 0.1);
    const lid = new THREE.Mesh(lidGeo, whiteMaterial);
    lid.position.set(0, 4.25, -1.75);
    toiletGroup.add(lid);

    // Flush Handle
    const handleGroup = new THREE.Group();
    const handleLeverGeo = new THREE.BoxGeometry(1, 0.2, 0.2);
    const handleLever = new THREE.Mesh(handleLeverGeo, whiteMaterial);
    handleLever.position.x = 0.5;
    const handleBaseGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.2, 16);
    const handleBase = new THREE.Mesh(handleBaseGeo, whiteMaterial);
    handleBase.rotation.z = Math.PI / 2;
    
    handleGroup.add(handleLever);
    handleGroup.add(handleBase);
    handleGroup.position.set(1.5, 2.5, -1);
    toiletGroup.add(handleGroup);

    toiletGroup.scale.set(0.7, 0.7, 0.7);
    toiletGroup.userData.baseScale = new THREE.Vector3(0.7, 0.7, 0.7);
    toiletGroup.userData.pulse = 0;
    
    toiletGroup.traverse(function(child) {
        if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
        }
    });

    return toiletGroup;
}

function createBeetStem() {
    const stemGroup = new THREE.Group();
    const stemMaterial = new THREE.MeshStandardMaterial({
        color: 0x5a8b43,
        roughness: 0.9
    });

    const numStems = 2 + Math.floor(Math.random() * 2); // 2 or 3 stems

    for (let i = 0; i < numStems; i++) {
        const stemHeight = 2 + Math.random() * 2;
        const stemGeo = new THREE.CylinderGeometry(0.05, 0.1, stemHeight, 8);
        const stem = new THREE.Mesh(stemGeo, stemMaterial);

        stem.position.y = stemHeight / 2;
        stem.rotation.x = (Math.random() - 0.5) * 0.5;
        stem.rotation.z = (Math.random() - 0.5) * 0.5;
        
        const leafGeo = new THREE.SphereGeometry(0.5, 8, 8);
        leafGeo.scale(1, 1.5, 0.1); // Flatten to make a leaf shape
        const leaf = new THREE.Mesh(leafGeo, stemMaterial);
        leaf.position.y = stemHeight - 0.2;
        leaf.rotation.x = Math.random() * Math.PI;
        
        const singleStem = new THREE.Group();
        singleStem.add(stem);
        singleStem.add(leaf);
        
        singleStem.rotation.y = (i / numStems) * Math.PI * 2 + Math.random() * 0.5;

        stemGroup.add(singleStem);
    }
    stemGroup.position.y = 0.8; // Position on top of the beet sphere
    return stemGroup;
}

function createBeets(count) {
    const beetTexture = textureLoader.load('beet_texture.png');
    beetTexture.wrapS = beetTexture.wrapT = THREE.RepeatWrapping;

    const beetMaterial = new THREE.MeshStandardMaterial({ 
        map: beetTexture,
        color: 0xffffff, // Use texture color
        roughness: 0.8 
    });
    const beetGeo = new THREE.SphereGeometry(1, 16, 16);
    
    // Deform geometry slightly for a more organic look
    const positionAttribute = beetGeo.getAttribute('position');
    for (let i = 0; i < positionAttribute.count; i++) {
        const x = positionAttribute.getX(i);
        const y = positionAttribute.getY(i);
        const z = positionAttribute.getZ(i);
        const noise = Math.random() * 0.1;
        positionAttribute.setXYZ(i, x * (1 + noise), y * (1 + noise), z * (1 + noise));
    }
    beetGeo.computeVertexNormals();


    for (let i = 0; i < count; i++) {
        const beet = new THREE.Mesh(beetGeo, beetMaterial);
        
        const stem = createBeetStem();
        beet.add(stem);

        const x = (Math.random() - 0.5) * 50;
        const y = (Math.random() - 0.5) * 40;
        const z = (Math.random() - 0.5) * 50;
        beet.position.set(x, y, z);
        
        beet.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
        
        const scale = Math.random() * 0.5 + 0.8;
        beet.scale.set(scale, scale, scale);
        beet.userData.baseScale = new THREE.Vector3(scale, scale, scale);
        beet.userData.pulse = 0;

        beet.castShadow = true;
        beet.receiveShadow = true;

        beet.userData.velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 0.01,
            (Math.random() - 0.5) * 0.01,
            (Math.random() - 0.5) * 0.01
        );
        
        beets.push(beet);
        scene.add(beet);
    }
}

function createParticles() {
    const particleGeometry = new THREE.BufferGeometry();
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const data = new Float32Array(PARTICLE_COUNT * 4); // x, y, z velocity, lifetime

    for (let i = 0; i < PARTICLE_COUNT; i++) {
        positions[i * 3 + 0] = 0;
        positions[i * 3 + 1] = 0;
        positions[i * 3 + 2] = 0;
        // Set lifetime to 0 so they are initially inactive
        data[i * 4 + 3] = 0;
    }

    particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particleGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    particleGeometry.setAttribute('data', new THREE.BufferAttribute(data, 4));

    const particleMaterial = new THREE.PointsMaterial({
        size: 0.5,
        map: new THREE.TextureLoader().load('asset_name.png'),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        vertexColors: true
    });

    particles = new THREE.Points(particleGeometry, particleMaterial);
    particles.visible = false; // Hide until experience starts
    scene.add(particles);
}

function triggerExplosion() {
    if (!particles) return;
    const count = 15; // Number of particles per beat
    const positions = particles.geometry.attributes.position;
    const colors = particles.geometry.attributes.color;
    const data = particles.geometry.attributes.data;
    const explosionColor = new THREE.Color(0x89CFF0); // Light blue for water splash

    for(let i=0; i<count; i++) {
        const index = particleCursor;
        particleCursor = (particleCursor + 1) % PARTICLE_COUNT;

        // Reset position to toilet water level
        positions.setXYZ(index, toilet.position.x, toilet.position.y - 0.5, toilet.position.z);
        
        // Set initial velocity - mostly upwards and outwards
        const angle = Math.random() * Math.PI * 2;
        const horizontalSpeed = Math.random() * 0.6 + 0.1;
        const verticalSpeed = Math.random() * 0.8 + 0.4;

        const vec = new THREE.Vector3(
            Math.cos(angle) * horizontalSpeed,
            verticalSpeed,
            Math.sin(angle) * horizontalSpeed,
        ).multiplyScalar(0.4);
        data.setXYZ(index, vec.x, vec.y, vec.z);

        // Reset lifetime
        data.setW(index, 1); // 1 = full lifetime

        // Set color
        colors.setXYZ(index, explosionColor.r, explosionColor.g, explosionColor.b);
    }
    positions.needsUpdate = true;
    colors.needsUpdate = true;
    data.needsUpdate = true;
}

function animate() {
    requestAnimationFrame(animate);

    const delta = clock.getDelta();
    const elapsedTime = clock.getElapsedTime();

    if (analyser) {
        const frequencyData = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(frequencyData);

        // Beat detection: check if amplitude is high enough AND it's time for the next beat
        const bassFrequencies = frequencyData.slice(0, 10);
        const averageBass = bassFrequencies.reduce((a, b) => a + b, 0) / bassFrequencies.length;
        const songTime = audioContext.currentTime - audioStartTime;

        if (averageBass > beatCutOff && songTime > beatTime + BEAT_INTERVAL) {
            beatTime = songTime;
            const pulseStrength = Math.min(1, (averageBass - beatCutOff) / (255 - beatCutOff) * 2);
            toilet.userData.pulse = pulseStrength;
            beets.forEach(b => b.userData.pulse = pulseStrength);
            triggerExplosion();
        }

        // Subtitle logic
        let currentSubtitle = '';
        if (subtitles.length > 0) {
            const subtitle = subtitles.find(s => songTime >= s.startTime && songTime <= s.endTime);
            if (subtitle) {
                currentSubtitle = subtitle.text;
            }
        }
        if (subtitleElement.innerHTML !== currentSubtitle) {
            subtitleElement.innerHTML = currentSubtitle;
        }
    }

    if (toilet) {
        // Apply pulse effect
        toilet.userData.pulse = Math.max(0, toilet.userData.pulse - delta * 4);
        const pulseAmount = toilet.userData.pulse * 0.2;
        toilet.scale.copy(toilet.userData.baseScale).addScalar(pulseAmount);

        // Keep existing bobbing motion
        toilet.position.y = 8 + Math.sin(elapsedTime * 0.5) * 2;
        toilet.rotation.y += delta * 0.1;
    }

    beets.forEach(beet => {
        // Apply pulse effect to beets
        beet.userData.pulse = Math.max(0, beet.userData.pulse - delta * 3);
        const beetPulse = beet.userData.pulse * 0.4;
        beet.scale.copy(beet.userData.baseScale).addScalar(beetPulse);

        beet.position.add(beet.userData.velocity);
        beet.rotation.x += beet.userData.velocity.x * 2;
        beet.rotation.y += beet.userData.velocity.y * 2;
        
        // Wrap around screen bounds
        if (Math.abs(beet.position.x) > 30) beet.position.x *= -0.99;
        if (Math.abs(beet.position.y) > 25) beet.position.y *= -0.99;
        if (Math.abs(beet.position.z) > 30) beet.position.z *= -0.99;
    });

    // Animate particles
    if (particles && particles.visible) {
        const positions = particles.geometry.attributes.position;
        const colors = particles.geometry.attributes.color;
        const data = particles.geometry.attributes.data;

        for (let i = 0; i < PARTICLE_COUNT; i++) {
            let lifetime = data.getW(i);
            if (lifetime > 0) {
                // Update velocity (gravity)
                let vy = data.getY(i);
                vy -= 0.01; // Gravity effect
                data.setY(i, vy);

                // Update position
                const vx = data.getX(i);
                const vz = data.getZ(i);
                positions.setXYZ(i, positions.getX(i) + vx * delta * 15, positions.getY(i) + vy * delta * 15, positions.getZ(i) + vz * delta * 15);
                
                // Decrease lifetime and fade out
                lifetime -= delta * 0.8;
                data.setW(i, lifetime);
                colors.setXYZ(i, colors.getX(i), colors.getY(i), lifetime);
            }
        }
        positions.needsUpdate = true;
        colors.needsUpdate = true;
        data.needsUpdate = true;
    }
    
    if (controls.enabled) {
        controls.update();
    }

    renderer.render(scene, camera);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// Subtitle parsing function
function parseSRT(srtText) {
    const subs = [];
    const lines = srtText.trim().replace(/\r/g, '').split('\n\n');

    const timeToSeconds = (timeStr) => {
        const [h, m, s] = timeStr.split(':');
        const [sec, ms] = s.split(',');
        return parseInt(h) * 3600 + parseInt(m) * 60 + parseInt(sec) + parseInt(ms) / 1000;
    };

    for (const line of lines) {
        const parts = line.split('\n');
        if (parts.length >= 3) {
            const [startTimeStr, endTimeStr] = parts[1].split(' --> ');
            const text = parts.slice(2).join('<br>');
            subs.push({
                startTime: timeToSeconds(startTimeStr),
                endTime: timeToSeconds(endTimeStr),
                text: text
            });
        }
    }
    return subs;
}

async function startExperience() {
    document.getElementById('info').style.display = 'none';
    if(particles) particles.visible = true;
    document.getElementById('letterbox').style.opacity = 1;

    // Fetch subtitles
    try {
        const response = await fetch('captions.srt');
        const srtText = await response.text();
        subtitles = parseSRT(srtText);
    } catch(e) {
        console.error("Could not load subtitles", e);
    }

    try {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const response = await fetch('Eminem - Lose Yourself (Official Video) (Explicit).mp3');
        const arrayBuffer = await response.arrayBuffer();
        const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
        
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.75;
        beatCutOff = 140; // Calibrated for this track, lowered for more sensitivity

        audioSource = audioContext.createBufferSource();
        audioSource.buffer = audioBuffer;

        audioSource.connect(analyser);
        analyser.connect(audioContext.destination);
        audioStartTime = audioContext.currentTime;
        audioSource.start(0);

        createCutscenes();

    } catch (e) {
        console.error("Error with audio playback", e);
    }
}

function createCutscenes() {
    const tl = gsap.timeline({
        onUpdate: () => controls.update()
    });
    controls.enabled = false; // Disable user control during the intro sequence

    // Song structure timings (approximate)
    const introEnd = 29;
    const verse1End = 58;
    const chorus1End = 80;
    const verse2End = 110;
    const chorus2End = 132;
    const bridgeEnd = 162;
    const verse3End = 200;

    // Center on toilet
    controls.target.copy(toilet.position);

    // Intro (0s - 29s): Slow zoom in from far away
    tl.to(camera.position, {
        x: 0, y: 10, z: 20,
        duration: introEnd,
        ease: 'power2.inOut'
    }, 0);

    // Verse 1 (29s - 58s): Slow orbit left
    tl.to(camera.position, {
        x: -25, y: 15, z: 25,
        duration: verse1End - introEnd,
        ease: 'sine.inOut'
    }, introEnd);
    tl.to(controls.target, {
        y: 12,
        duration: verse1End - introEnd,
        ease: 'sine.inOut'
    }, introEnd);

    // Chorus 1 (58s - 80s): Faster cut to front, slight zoom
    tl.to(camera.position, {
        x: 0, y: 5, z: 15,
        duration: 2,
        ease: 'power3.inOut'
    }, verse1End);
    tl.to(controls.target, {
        y: 8,
        duration: 2,
        ease: 'power3.inOut'
    }, verse1End);

    // Verse 2 (80s - 110s): Orbit right and pull back
    tl.to(camera.position, {
        x: 30, y: 20, z: 35,
        duration: verse2End - chorus1End,
        ease: 'sine.inOut'
    }, chorus1End);

    // Chorus 2 (110s - 132s): Dramatic low angle
    tl.to(camera.position, {
        x: 10, y: -5, z: 20,
        duration: 2,
        ease: 'power3.inOut'
    }, chorus2End);

    // Bridge (132s - 162s): Slow drift upwards
     tl.to(camera.position, {
        y: 40, z: 40,
        duration: bridgeEnd - chorus2End,
        ease: 'power2.in'
    }, chorus2End);
     tl.to(controls.target, {
        y: 20,
        duration: bridgeEnd - chorus2End,
        ease: 'power2.in'
    }, chorus2End);

    // Verse 3 & Outro (162s+): Give control back to the user
    tl.call(() => {
        controls.enabled = true;
    }, [], verse3End);
}

init();
animate();