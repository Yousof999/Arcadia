import * as THREE from 'three';

// ============================================
// GAME STATE & CONFIGURATION
// ============================================
const CONFIG = {
    arenaSize: 60,
    wallHeight: 8,
    pillarCount: 14,
    coverBlockCount: 10,
    playerHeight: 1.7,
    playerRadius: 0.45,
    playerSpeed: 8.5,
    sprintMultiplier: 1.65,
    jumpForce: 9.5,
    gravity: 24,
    dashForce: 17,
    dashCooldown: 1.4,
    maxHealth: 100,
    botCount: 5,
    botBaseSpeed: 4.2,
    botBaseAccuracy: 0.45,
    botBaseReactionTime: 0.8,
    botHealth: 80,
    roundsPerMatch: 5,
    bulletSpeed: 120,
    botFireRate: 0.9,
    botBulletSpeed: 80,
    botBulletDamage: 12,
    equipDuration: 0.34,
    weapons: {
        rifle: {
            slot: 1,
            name: 'RIFLE',
            magSize: 30,
            fireRate: 0.12,
            reloadTime: 1.4,
            damage: 18,
            pellets: 1,
            spread: 0.008,
            color: 0x2563eb,
        },
        shotgun: {
            slot: 2,
            name: 'SHOTGUN',
            magSize: 5,
            fireRate: 0.65,
            reloadTime: 1.7,
            damage: 16,
            pellets: 8,
            spread: 0.095,
            color: 0xd97706,
        },
        smg: {
            slot: 4,
            name: 'SMG',
            magSize: 40,
            fireRate: 0.075,
            reloadTime: 1.25,
            damage: 12,
            pellets: 1,
            spread: 0.024,
            color: 0x0ea5e9,
        },
    },
    grenade: {
        slot: 3,
        name: 'GRENADE',
        fuseTime: 1.4,
        blastRadius: 7.0,
        damage: 999,
        throwSpeed: 22,
        throwUpwardBoost: 5.5,
        cooldown: 4.0,
    },
};

const RANKS = [
    { name: 'BRONZE', divisions: ['III', 'II', 'I'], rpPerDiv: 100, color: 'rank-bronze' },
    { name: 'SILVER', divisions: ['III', 'II', 'I'], rpPerDiv: 100, color: 'rank-silver' },
    { name: 'GOLD', divisions: ['III', 'II', 'I'], rpPerDiv: 100, color: 'rank-gold' },
    { name: 'PLATINUM', divisions: ['III', 'II', 'I'], rpPerDiv: 100, color: 'rank-platinum' },
    { name: 'DIAMOND', divisions: ['III', 'II', 'I'], rpPerDiv: 100, color: 'rank-diamond' },
    { name: 'MASTER', divisions: ['I'], rpPerDiv: Infinity, color: 'rank-master' },
];

const WIN_RP = 25;
const LOSE_RP = -20;

// ============================================
// AUDIO SYSTEM (Web Audio API)
// ============================================
class AudioEngine {
    constructor() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.connect(this.ctx.destination);
        this.masterGain.gain.value = 0.5;
        this.enabled = true;
    }

    resume() {
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    createOscillator(type, freq, duration, gain = 0.3, freqEnd = null) {
        if (!this.ctx || !this.enabled) return null;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gainNode = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (freqEnd) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
        }
        gainNode.gain.setValueAtTime(Math.max(0.001, gain), now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gainNode);
        gainNode.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + duration + 0.01);
        return osc;
    }

    createNoise(duration, gain = 0.2, filterFreq = 2000, filterType = 'lowpass') {
        if (!this.ctx || !this.enabled) return null;
        const now = this.ctx.currentTime;
        const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.setValueAtTime(filterFreq, now);
        const gainNode = this.ctx.createGain();
        gainNode.gain.setValueAtTime(Math.max(0.001, gain), now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);
        source.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(this.masterGain);
        source.start(now);
        source.stop(now + duration + 0.01);
        return source;
    }

    playShoot(mode = 'rifle') {
        if (mode === 'shotgun') {
            this.createOscillator('sawtooth', 140, 0.14, 0.25, 42);
            this.createNoise(0.22, 0.25, 1600, 'lowpass');
        } else if (mode === 'smg') {
            this.createOscillator('square', 260, 0.04, 0.12, 110);
            this.createNoise(0.06, 0.09, 3600, 'highpass');
        } else {
            this.createOscillator('square', 200, 0.05, 0.15, 80);
            this.createNoise(0.08, 0.1, 3000, 'highpass');
            this.createOscillator('sine', 150, 0.1, 0.08, 60);
        }
    }

    playEquip() {
        this.createOscillator('triangle', 260, 0.06, 0.1, 420);
    }

    playReload() {
        this.createOscillator('triangle', 320, 0.08, 0.12, 480);
        setTimeout(() => this.createOscillator('triangle', 520, 0.1, 0.14, 680), 180);
    }

    playEmptyClick() {
        this.createOscillator('square', 900, 0.03, 0.08, 600);
    }

    playGrenadeThrow() {
        this.createOscillator('sine', 240, 0.12, 0.12, 420);
    }

    playExplosion() {
        this.createOscillator('sawtooth', 110, 0.55, 0.35, 25);
        this.createNoise(0.65, 0.4, 900, 'lowpass');
    }

    playStep(isSprint = false) {
        this.createNoise(0.035, isSprint ? 0.055 : 0.035, isSprint ? 900 : 650, 'lowpass');
    }

    playHit() {
        this.createOscillator('sine', 800, 0.06, 0.2, 1200);
        this.createOscillator('triangle', 400, 0.08, 0.1, 600);
    }

    playKill() {
        this.createOscillator('sine', 600, 0.1, 0.2, 1000);
        this.createOscillator('sine', 800, 0.1, 0.15, 1400);
        this.createOscillator('sine', 1000, 0.15, 0.1, 1800);
    }

    playDamage() {
        this.createOscillator('sawtooth', 200, 0.15, 0.15, 80);
        this.createNoise(0.2, 0.15, 500, 'lowpass');
    }

    playJump() {
        this.createOscillator('sine', 180, 0.08, 0.1, 350);
    }

    playDash() {
        this.createNoise(0.15, 0.15, 2000, 'highpass');
        this.createOscillator('sine', 120, 0.1, 0.1, 40);
    }

    playRoundStart() {
        [440, 554, 659, 880].forEach((f, i) => {
            setTimeout(() => this.createOscillator('sine', f, 0.2, 0.1), i * 80);
        });
    }

    playVictory() {
        [523, 659, 784, 1047].forEach((f, i) => {
            setTimeout(() => this.createOscillator('triangle', f, 0.3, 0.15), i * 120);
        });
    }

    playDefeat() {
        [349, 311, 294, 262].forEach((f, i) => {
            setTimeout(() => this.createOscillator('sawtooth', f, 0.4, 0.15), i * 150);
        });
    }

    playBotShoot() {
        this.createOscillator('square', 180, 0.04, 0.08, 60);
        this.createNoise(0.06, 0.06, 2500, 'highpass');
    }
}

// ============================================
// RANK SYSTEM
// ============================================
class RankSystem {
    constructor() {
        this.load();
    }

    load() {
        const data = localStorage.getItem('tacticalFPS_rank');
        if (data) {
            try {
                const parsed = JSON.parse(data);
                this.rp = Math.max(0, Number(parsed.rp) || 0);
            } catch {
                this.rp = 0;
            }
        } else {
            this.rp = 0;
        }
        this.updateRank();
    }

    save() {
        localStorage.setItem('tacticalFPS_rank', JSON.stringify({ rp: this.rp }));
    }

    updateRank() {
        let remaining = this.rp;
        this.rankIndex = 0;
        this.divisionIndex = 0;
        this.rpInDivision = 0;
        this.rpForNextDivision = 100;

        for (let i = 0; i < RANKS.length; i++) {
            const rank = RANKS[i];
            if (i === RANKS.length - 1 || !Number.isFinite(rank.rpPerDiv)) {
                this.rankIndex = i;
                this.divisionIndex = 0;
                this.rpInDivision = remaining;
                this.rpForNextDivision = Infinity;
                break;
            }
            const totalDivRp = rank.divisions.length * rank.rpPerDiv;
            if (remaining >= totalDivRp) {
                remaining -= totalDivRp;
            } else {
                this.rankIndex = i;
                this.divisionIndex = Math.floor(remaining / rank.rpPerDiv);
                this.rpInDivision = remaining % rank.rpPerDiv;
                this.rpForNextDivision = rank.rpPerDiv - this.rpInDivision;
                break;
            }
        }

        const currentRankObj = RANKS[this.rankIndex];
        this.rankName = currentRankObj.name;
        this.division = currentRankObj.divisions[this.divisionIndex];
        this.rankColorClass = currentRankObj.color;
        this.fullRank = `${this.rankName} ${this.division}`;
        this.progressPercent = Number.isFinite(currentRankObj.rpPerDiv)
            ? Math.min(100, Math.max(0, (this.rpInDivision / currentRankObj.rpPerDiv) * 100))
            : 100;
    }

    addRP(amount) {
        this.rp = Math.max(0, this.rp + amount);
        this.updateRank();
        this.save();
    }

    getDifficultyMultiplier() {
        const baseMult = 1 + this.rankIndex * 0.18;
        const divMult = 1 + this.divisionIndex * 0.05;
        return Math.min(baseMult * divMult, 2.5);
    }

    getBotStats() {
        const mult = this.getDifficultyMultiplier();
        return {
            speed: CONFIG.botBaseSpeed * mult,
            accuracy: Math.min(0.9, CONFIG.botBaseAccuracy * mult),
            reactionTime: Math.max(0.15, CONFIG.botBaseReactionTime / mult),
            health: Math.round(CONFIG.botHealth * (1 + this.rankIndex * 0.1)),
        };
    }
}

// ============================================
// PROCEDURAL GEOMETRY (LIGHT / WHITE ARENA + WEAPONS + HUMANOID BOTS)
// ============================================
class GeometryFactory {
    static createArena(size, wallHeight) {
        const group = new THREE.Group();

        const floorGeo = new THREE.PlaneGeometry(size, size, 30, 30);
        const floorMat = new THREE.MeshStandardMaterial({
            color: 0xf8fafc,
            roughness: 0.75,
            metalness: 0.05,
        });
        const floor = new THREE.Mesh(floorGeo, floorMat);
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        group.add(floor);

        const gridGeo = new THREE.BufferGeometry();
        const gridPositions = [];
        const gridSize = 30;
        const step = size / gridSize;
        for (let i = -gridSize / 2; i <= gridSize / 2; i++) {
            const pos = i * step;
            gridPositions.push(-size / 2, 0.02, pos, size / 2, 0.02, pos);
            gridPositions.push(pos, 0.02, -size / 2, pos, 0.02, size / 2);
        }
        gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPositions, 3));
        const gridMat = new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.75 });
        const grid = new THREE.LineSegments(gridGeo, gridMat);
        group.add(grid);

        const wallGeo = new THREE.BoxGeometry(size, wallHeight, 1);
        const wallMat = new THREE.MeshStandardMaterial({
            color: 0xe2e8f0,
            roughness: 0.6,
            metalness: 0.1,
        });
        const wallPositions = [
            [0, wallHeight / 2, -size / 2, 0],
            [0, wallHeight / 2, size / 2, 0],
            [-size / 2, wallHeight / 2, 0, Math.PI / 2],
            [size / 2, wallHeight / 2, 0, Math.PI / 2],
        ];
        wallPositions.forEach(([x, y, z, rot]) => {
            const wall = new THREE.Mesh(wallGeo, wallMat);
            wall.position.set(x, y, z);
            wall.rotation.y = rot;
            wall.castShadow = true;
            wall.receiveShadow = true;
            wall.userData.isWall = true;
            group.add(wall);
        });

        const stripGeo = new THREE.BoxGeometry(size, 0.25, 0.35);
        const stripMat = new THREE.MeshBasicMaterial({ color: 0x2563eb });
        [-size / 2, size / 2].forEach((z) => {
            const strip = new THREE.Mesh(stripGeo, stripMat);
            strip.position.set(0, wallHeight - 0.15, z);
            group.add(strip);
        });
        const stripGeo2 = new THREE.BoxGeometry(0.35, 0.25, size);
        [-size / 2, size / 2].forEach((x) => {
            const strip = new THREE.Mesh(stripGeo2, stripMat);
            strip.position.set(x, wallHeight - 0.15, 0);
            group.add(strip);
        });

        return group;
    }

    static createPillars(count, arenaSize, wallHeight, collidersOut = null) {
        const group = new THREE.Group();
        const radiusCylinder = 1.25;
        const pillarGeo = new THREE.CylinderGeometry(radiusCylinder, 1.32, wallHeight, 14);
        const pillarMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.5,
            metalness: 0.08,
        });

        const margin = 7;
        const availableSize = arenaSize - margin * 2;

        for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            const dist = availableSize * 0.34 + Math.random() * availableSize * 0.14;
            const x = Math.cos(angle) * dist;
            const z = Math.sin(angle) * dist;

            const pillar = new THREE.Mesh(pillarGeo, pillarMat);
            pillar.position.set(x, wallHeight / 2, z);
            pillar.castShadow = true;
            pillar.receiveShadow = true;
            pillar.userData.isCover = true;
            group.add(pillar);

            const capGeo = new THREE.CylinderGeometry(1.4, 1.4, 0.35, 14);
            const capMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.2 });
            const cap = new THREE.Mesh(capGeo, capMat);
            cap.position.set(x, wallHeight - 0.18, z);
            cap.castShadow = true;
            group.add(cap);

            if (collidersOut) {
                collidersOut.push({
                    type: 'cylinder',
                    x,
                    z,
                    radius: radiusCylinder,
                    minY: 0,
                    maxY: wallHeight,
                });
            }
        }

        return group;
    }

    static createCoverBlocks(count, arenaSize, collidersOut = null) {
        const group = new THREE.Group();
        const blockSize = 3;
        const blockGeo = new THREE.BoxGeometry(blockSize, blockSize, blockSize);
        const blockMat = new THREE.MeshStandardMaterial({
            color: 0xf1f5f9,
            roughness: 0.55,
            metalness: 0.08,
        });
        const trimGeo = new THREE.BoxGeometry(blockSize + 0.04, 0.16, blockSize + 0.04);
        const trimMat = new THREE.MeshStandardMaterial({
            color: 0x64748b,
            roughness: 0.5,
            metalness: 0.2,
        });

        const margin = 9;
        const availableSize = arenaSize - margin * 2;

        for (let i = 0; i < count; i++) {
            let x = 0;
            let z = 0;
            let attempts = 0;
            do {
                x = (Math.random() - 0.5) * availableSize;
                z = (Math.random() - 0.5) * availableSize;
                attempts++;
            } while (attempts < 60 && x * x + z * z < 49);

            const block = new THREE.Mesh(blockGeo, blockMat);
            block.position.set(x, blockSize / 2, z);
            block.castShadow = true;
            block.receiveShadow = true;
            block.userData.isCover = true;
            group.add(block);

            const trim = new THREE.Mesh(trimGeo, trimMat);
            trim.position.set(x, blockSize - 0.08, z);
            group.add(trim);

            if (collidersOut) {
                collidersOut.push({
                    type: 'box',
                    minX: x - blockSize / 2,
                    maxX: x + blockSize / 2,
                    minZ: z - blockSize / 2,
                    maxZ: z + blockSize / 2,
                    minY: 0,
                    maxY: blockSize,
                });
            }
        }

        return group;
    }

    static createWeapon(type = 'rifle') {
        const group = new THREE.Group();
        const isShotgun = type === 'shotgun';
        const isSmg = type === 'smg';

        const bodyGeo = new THREE.BoxGeometry(
            isShotgun ? 0.14 : isSmg ? 0.1 : 0.12,
            isShotgun ? 0.17 : isSmg ? 0.15 : 0.18,
            isShotgun ? 0.68 : isSmg ? 0.42 : 0.55
        );
        const bodyMat = new THREE.MeshStandardMaterial({
            color: isShotgun ? 0x7c2d12 : isSmg ? 0x0f172a : 0x1e293b,
            roughness: 0.4,
            metalness: isShotgun ? 0.45 : 0.7,
        });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.z = isShotgun ? -0.24 : isSmg ? -0.16 : -0.2;
        group.add(body);

        const barrelGeo = new THREE.CylinderGeometry(
            isShotgun ? 0.036 : isSmg ? 0.02 : 0.025,
            isShotgun ? 0.04 : isSmg ? 0.024 : 0.03,
            isShotgun ? 0.44 : isSmg ? 0.24 : 0.35,
            12
        );
        const barrelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.85 });
        const barrel = new THREE.Mesh(barrelGeo, barrelMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.z = isShotgun ? -0.62 : isSmg ? -0.36 : -0.5;
        group.add(barrel);

        // Removable magazine / ammo cell for reload animation
        const magGeo = isShotgun
            ? new THREE.BoxGeometry(0.11, 0.09, 0.22)
            : new THREE.BoxGeometry(0.09, 0.24, 0.13);
        const magMat = new THREE.MeshStandardMaterial({
            color: isShotgun ? 0xd97706 : isSmg ? 0x0284c7 : 0x475569,
            roughness: 0.4,
            metalness: 0.6,
        });
        const magMesh = new THREE.Mesh(magGeo, magMat);
        const magRestPos = isShotgun
            ? new THREE.Vector3(0, -0.09, -0.45)
            : new THREE.Vector3(0, -0.19, 0.02);
        magMesh.position.copy(magRestPos);
        group.add(magMesh);

        const gripGeo = new THREE.BoxGeometry(0.08, 0.17, 0.11);
        const gripMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.5 });
        const grip = new THREE.Mesh(gripGeo, gripMat);
        grip.position.set(0, -0.21, 0.2);
        group.add(grip);

        const flashGeo = new THREE.ConeGeometry(isShotgun ? 0.14 : 0.08, isShotgun ? 0.34 : 0.25, 8);
        const flashMat = new THREE.MeshBasicMaterial({
            color: isShotgun ? 0xf59e0b : 0xffaa00,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
        });
        const flash = new THREE.Mesh(flashGeo, flashMat);
        flash.rotation.x = -Math.PI / 2;
        flash.position.z = isShotgun ? -0.85 : isSmg ? -0.52 : -0.68;
        flash.userData.isMuzzleFlash = true;
        group.add(flash);

        group.userData = {
            recoil: 0,
            targetRecoil: 0,
            flash,
            magMesh,
            magRestPos,
        };

        return group;
    }

    static createGrenadeViewmodel() {
        const group = new THREE.Group();
        const bodyGeo = new THREE.SphereGeometry(0.13, 14, 14);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4, metalness: 0.4 });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        group.add(body);

        const capGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.07, 10);
        const capMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.8 });
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.y = 0.14;
        group.add(cap);

        group.userData = {
            recoil: 0,
            targetRecoil: 0,
            flash: null,
            magMesh: null,
            magRestPos: null,
        };
        return group;
    }

    static createGrenadeMesh() {
        const group = new THREE.Group();
        const bodyGeo = new THREE.SphereGeometry(0.14, 12, 12);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4, metalness: 0.4 });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.castShadow = true;
        group.add(body);

        const capGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.08, 10);
        const capMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.8 });
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.y = 0.15;
        group.add(cap);

        return group;
    }

    static createExplosionEffect(position, radius) {
        const group = new THREE.Group();
        group.position.copy(position);

        const sphereGeo = new THREE.SphereGeometry(1, 20, 20);
        const sphereMat = new THREE.MeshBasicMaterial({
            color: 0xf97316,
            transparent: true,
            opacity: 0.75,
        });
        const fireball = new THREE.Mesh(sphereGeo, sphereMat);
        fireball.scale.setScalar(0.5);
        group.add(fireball);

        const ringGeo = new THREE.RingGeometry(0.6, 1.0, 28);
        const ringMat = new THREE.MeshBasicMaterial({
            color: 0xef4444,
            transparent: true,
            opacity: 0.8,
            side: THREE.DoubleSide,
        });
        const shockwave = new THREE.Mesh(ringGeo, ringMat);
        shockwave.rotation.x = -Math.PI / 2;
        shockwave.position.y = 0.08;
        shockwave.scale.setScalar(0.5);
        group.add(shockwave);

        group.userData = {
            isExplosion: true,
            time: 0,
            maxTime: 0.55,
            maxRadius: radius,
            fireball,
            shockwave,
        };
        return group;
    }

    static createBot(botStats) {
        const group = new THREE.Group();

        const suitMat = new THREE.MeshStandardMaterial({
            color: 0xdc2626,
            roughness: 0.5,
            metalness: 0.15,
        });
        const darkGearMat = new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            roughness: 0.6,
            metalness: 0.25,
        });
        const skinMat = new THREE.MeshStandardMaterial({
            color: 0xf1c27d,
            roughness: 0.65,
            metalness: 0.05,
        });

        const torsoGeo = new THREE.BoxGeometry(0.56, 0.72, 0.3);
        const torso = new THREE.Mesh(torsoGeo, suitMat);
        torso.position.y = 1.22;
        torso.castShadow = true;
        torso.receiveShadow = true;
        group.add(torso);

        const headGeo = new THREE.SphereGeometry(0.21, 16, 16);
        const head = new THREE.Mesh(headGeo, skinMat);
        head.position.y = 1.82;
        head.castShadow = true;
        group.add(head);

        const helmetGeo = new THREE.SphereGeometry(0.225, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
        const helmet = new THREE.Mesh(helmetGeo, darkGearMat);
        helmet.position.y = 1.84;
        helmet.castShadow = true;
        group.add(helmet);

        const visorGeo = new THREE.BoxGeometry(0.26, 0.07, 0.12);
        const visorMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const visor = new THREE.Mesh(visorGeo, visorMat);
        visor.position.set(0, 1.84, 0.18);
        group.add(visor);

        const leftLegPivot = new THREE.Group();
        leftLegPivot.position.set(-0.15, 0.86, 0);
        const legGeo = new THREE.BoxGeometry(0.18, 0.82, 0.2);
        const leftLegMesh = new THREE.Mesh(legGeo, darkGearMat);
        leftLegMesh.position.y = -0.41;
        leftLegMesh.castShadow = true;
        leftLegPivot.add(leftLegMesh);
        group.add(leftLegPivot);

        const rightLegPivot = new THREE.Group();
        rightLegPivot.position.set(0.15, 0.86, 0);
        const rightLegMesh = new THREE.Mesh(legGeo, darkGearMat);
        rightLegMesh.position.y = -0.41;
        rightLegMesh.castShadow = true;
        rightLegPivot.add(rightLegMesh);
        group.add(rightLegPivot);

        const leftArmPivot = new THREE.Group();
        leftArmPivot.position.set(-0.37, 1.52, 0);
        const armGeo = new THREE.BoxGeometry(0.14, 0.62, 0.16);
        const leftArmMesh = new THREE.Mesh(armGeo, suitMat);
        leftArmMesh.position.y = -0.28;
        leftArmMesh.castShadow = true;
        leftArmPivot.add(leftArmMesh);
        group.add(leftArmPivot);

        const rightArmPivot = new THREE.Group();
        rightArmPivot.position.set(0.37, 1.52, 0);
        const rightArmMesh = new THREE.Mesh(armGeo, suitMat);
        rightArmMesh.position.set(0, -0.22, 0.14);
        rightArmMesh.rotation.x = -Math.PI / 3;
        rightArmMesh.castShadow = true;
        rightArmPivot.add(rightArmMesh);

        const gunGeo = new THREE.BoxGeometry(0.07, 0.09, 0.52);
        const gun = new THREE.Mesh(gunGeo, darkGearMat);
        gun.position.set(-0.04, -0.34, 0.36);
        gun.castShadow = true;
        rightArmPivot.add(gun);
        group.add(rightArmPivot);

        const barGroup = new THREE.Group();
        barGroup.position.y = 2.35;

        const bgGeo = new THREE.PlaneGeometry(1.2, 0.15);
        const bgMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
        const bg = new THREE.Mesh(bgGeo, bgMat);
        bg.position.z = 0.01;
        barGroup.add(bg);

        const fillGeo = new THREE.PlaneGeometry(1.1, 0.1);
        const fillMat = new THREE.MeshBasicMaterial({ color: 0x16a34a, side: THREE.DoubleSide });
        const fill = new THREE.Mesh(fillGeo, fillMat);
        fill.userData.isHealthFill = true;
        barGroup.add(fill);

        group.add(barGroup);
        group.userData = {
            health: botStats.health,
            maxHealth: botStats.health,
            healthBar: barGroup,
            healthFill: fill,
            leftLeg: leftLegPivot,
            rightLeg: rightLegPivot,
            leftArm: leftArmPivot,
            rightArm: rightArmPivot,
            walkCycle: Math.random() * Math.PI * 2,
            speed: botStats.speed,
            accuracy: botStats.accuracy,
            reactionTime: botStats.reactionTime,
            lastShot: 0,
            state: 'patrol',
            target: null,
            coverTarget: null,
            flankTarget: null,
            patrolPoint: null,
            flankDirection: 1,
            stuckTimer: 0,
            lastPos: new THREE.Vector3(),
        };

        return group;
    }

    static createBullet(color, size = 0.05) {
        const geo = new THREE.SphereGeometry(size, 8, 8);
        const mat = new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.95,
        });
        const bullet = new THREE.Mesh(geo, mat);
        const trailGeo = new THREE.CylinderGeometry(size * 0.5, size * 0.1, 0.5, 6);
        const trailMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 });
        const trail = new THREE.Mesh(trailGeo, trailMat);
        bullet.add(trail);
        return bullet;
    }

    static createHitEffect(position, isKill = false) {
        const group = new THREE.Group();
        const count = isKill ? 20 : 10;
        const color = isKill ? 0xf59e0b : 0x16a34a;

        for (let i = 0; i < count; i++) {
            const geo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
            const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
            const particle = new THREE.Mesh(geo, mat);
            particle.position.copy(position);
            particle.userData = {
                velocity: new THREE.Vector3(
                    (Math.random() - 0.5) * 8,
                    Math.random() * 5 + 2,
                    (Math.random() - 0.5) * 8
                ),
                life: 1.0,
                maxLife: 1.0,
            };
            group.add(particle);
        }
        group.userData = { isHitEffect: true, time: 0 };
        return group;
    }
}

// ============================================
// COLLISION HELPERS (Circle vs Cylinder / AABB)
// ============================================
function resolveCircleColliders(pos, radius, colliders) {
    for (const c of colliders) {
        if (c.type === 'cylinder') {
            const dx = pos.x - c.x;
            const dz = pos.z - c.z;
            const distSq = dx * dx + dz * dz;
            const minDist = radius + c.radius;
            if (distSq < minDist * minDist) {
                const dist = Math.sqrt(distSq) || 0.0001;
                const nx = dx / dist;
                const nz = dz / dist;
                pos.x = c.x + nx * minDist;
                pos.z = c.z + nz * minDist;
            }
        } else if (c.type === 'box') {
            const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
            const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
            const dx = pos.x - closestX;
            const dz = pos.z - closestZ;
            const distSq = dx * dx + dz * dz;
            if (distSq < radius * radius) {
                const dist = Math.sqrt(distSq);
                if (dist > 0.0001) {
                    const overlap = radius - dist;
                    pos.x += (dx / dist) * overlap;
                    pos.z += (dz / dist) * overlap;
                } else {
                    const penLeft = Math.abs(pos.x - c.minX);
                    const penRight = Math.abs(c.maxX - pos.x);
                    const penTop = Math.abs(pos.z - c.minZ);
                    const penBottom = Math.abs(c.maxZ - pos.z);
                    const minPen = Math.min(penLeft, penRight, penTop, penBottom);
                    if (minPen === penLeft) pos.x = c.minX - radius;
                    else if (minPen === penRight) pos.x = c.maxX + radius;
                    else if (minPen === penTop) pos.z = c.minZ - radius;
                    else pos.z = c.maxZ + radius;
                }
            }
        }
    }
}

function pointHitsCollider(pt, colliders) {
    for (const c of colliders) {
        if (pt.y < c.minY || pt.y > c.maxY) continue;
        if (c.type === 'cylinder') {
            const dx = pt.x - c.x;
            const dz = pt.z - c.z;
            if (dx * dx + dz * dz <= c.radius * c.radius) return true;
        } else if (c.type === 'box') {
            if (pt.x >= c.minX && pt.x <= c.maxX && pt.z >= c.minZ && pt.z <= c.maxZ) {
                return true;
            }
        }
    }
    return false;
}

// ============================================
// PLAYER CONTROLLER (SLOTS 1-4 + EQUIP DROP + MAG RELOAD ANIM)
// ============================================
class PlayerController {
    constructor(camera, scene, audio, weapons = {}, onShotFired = null, onGrenadeExplode = null) {
        this.camera = camera;
        this.scene = scene;
        this.audio = audio;
        this.weapons = weapons;
        this.onShotFired = onShotFired;
        this.onGrenadeExplode = onGrenadeExplode;

        this.velocity = new THREE.Vector3();
        this.horizontalVel = new THREE.Vector3();
        this.moveState = { forward: false, backward: false, left: false, right: false };
        this.canJump = true;
        this.isSprinting = false;
        this.lastDash = -Infinity;

        this.health = CONFIG.maxHealth;
        this.maxHealth = CONFIG.maxHealth;
        this.isAlive = true;
        this.isLocked = false;
        this.canInteract = () => true;

        this.pitch = 0;
        this.yaw = 0;
        this.pitchObject = new THREE.Object3D();
        this.yawObject = new THREE.Object3D();
        this.yawObject.add(this.pitchObject);
        this.pitchObject.add(this.camera);

        this.walkPhase = 0;
        this.lastStepIndex = 0;
        this.weaponBob = 0;
        this.targetSway = new THREE.Vector2();
        this._flashTimeout = null;
        this._reloadTimeout = null;

        this.currentSlot = 'rifle';
        this.equipProgress = 1;
        this.ammo = {
            rifle: CONFIG.weapons.rifle.magSize,
            shotgun: CONFIG.weapons.shotgun.magSize,
            smg: CONFIG.weapons.smg.magSize,
        };
        this.isReloading = false;
        this.reloadDuration = 1.4;
        this.reloadRemaining = 0;

        this.grenades = 1;
        this.lastGrenadeRefill = performance.now() / 1000;
        this.activeGrenades = [];

        this.lastFireTime = 0;
        this.bullets = [];
        this.isFiring = false;

        this.applySlotVisibility();
        this.setupEventListeners();
    }

    resetLoadout() {
        clearTimeout(this._reloadTimeout);
        this.currentSlot = 'rifle';
        this.equipProgress = 0;
        this.ammo.rifle = CONFIG.weapons.rifle.magSize;
        this.ammo.shotgun = CONFIG.weapons.shotgun.magSize;
        this.ammo.smg = CONFIG.weapons.smg.magSize;
        this.isReloading = false;
        this.reloadRemaining = 0;
        this.grenades = 1;
        this.lastGrenadeRefill = performance.now() / 1000;
        this.activeGrenades.forEach((g) => this.scene.remove(g.mesh));
        this.activeGrenades = [];
        this.resetMagMeshes();
        this.applySlotVisibility();
    }

    resetMagMeshes() {
        if (!this.weapons) return;
        Object.values(this.weapons).forEach((mesh) => {
            if (mesh?.userData?.magMesh && mesh?.userData?.magRestPos) {
                mesh.userData.magMesh.position.copy(mesh.userData.magRestPos);
            }
        });
    }

    applySlotVisibility() {
        if (!this.weapons) return;
        Object.entries(this.weapons).forEach(([key, mesh]) => {
            if (!mesh) return;
            mesh.visible = key === this.currentSlot;
        });
    }

    selectSlot(slotKey) {
        const isWeapon = Boolean(CONFIG.weapons[slotKey]);
        const isGrenade = slotKey === 'grenade';
        if (!isWeapon && !isGrenade) return;
        if (this.currentSlot === slotKey) return;

        clearTimeout(this._reloadTimeout);
        this.isReloading = false;
        this.reloadRemaining = 0;
        this.resetMagMeshes();

        this.currentSlot = slotKey;
        this.equipProgress = 0;
        this.applySlotVisibility();
        this.audio.playEquip();
    }

    startReload() {
        const wCfg = CONFIG.weapons[this.currentSlot];
        if (!wCfg || this.isReloading) return;
        if (this.ammo[this.currentSlot] >= wCfg.magSize) return;

        this.isReloading = true;
        this.isFiring = false;
        this.reloadDuration = wCfg.reloadTime;
        this.reloadRemaining = wCfg.reloadTime;
        this.audio.playReload();

        clearTimeout(this._reloadTimeout);
        this._reloadTimeout = setTimeout(() => {
            if (!this.isReloading) return;
            this.ammo[this.currentSlot] = wCfg.magSize;
            this.isReloading = false;
            this.reloadRemaining = 0;
            this.resetMagMeshes();
        }, wCfg.reloadTime * 1000);
    }

    throwGrenade() {
        const now = performance.now() / 1000;
        if (this.grenades <= 0) {
            this.audio.playEmptyClick();
            return;
        }

        this.grenades--;
        if (this.grenades === 0) {
            this.lastGrenadeRefill = now;
        }

        this.audio.playGrenadeThrow();

        const gMesh = this.getActiveViewmodel();
        if (gMesh && gMesh.userData) {
            gMesh.userData.targetRecoil = 0.55;
        }

        const mesh = GeometryFactory.createGrenadeMesh();
        const pos = new THREE.Vector3();
        this.camera.getWorldPosition(pos);
        const dir = new THREE.Vector3();
        this.camera.getWorldDirection(dir);

        pos.addScaledVector(dir, 0.75);
        pos.y -= 0.15;
        mesh.position.copy(pos);
        this.scene.add(mesh);

        const vel = dir.clone().multiplyScalar(CONFIG.grenade.throwSpeed);
        vel.y += CONFIG.grenade.throwUpwardBoost;

        this.activeGrenades.push({
            mesh,
            velocity: vel,
            fuseRemaining: CONFIG.grenade.fuseTime,
        });
    }

    setupEventListeners() {
        const canvas = document.getElementById('game-canvas');
        if (canvas) {
            canvas.addEventListener('click', () => {
                if (!this.canInteract()) return;
                this.audio.resume();
                if (!document.pointerLockElement && typeof canvas.requestPointerLock === 'function') {
                    canvas.requestPointerLock();
                }
            });
        }

        document.addEventListener('pointerlockchange', () => {
            this.isLocked = document.pointerLockElement === canvas;
            if (!this.isLocked) {
                this.isFiring = false;
            }
            const hud = document.getElementById('hud');
            if (hud && this.canInteract()) {
                hud.classList.toggle('hidden', !this.isLocked);
            }
        });

        document.addEventListener('mousemove', (e) => {
            if (!this.isLocked || !this.canInteract()) return;
            this.yaw -= e.movementX * 0.0022;
            this.pitch -= e.movementY * 0.0022;
            this.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, this.pitch));

            this.targetSway.x = THREE.MathUtils.clamp(e.movementX * 0.0005, -0.02, 0.02);
            this.targetSway.y = THREE.MathUtils.clamp(-e.movementY * 0.0005, -0.02, 0.02);
        });

        const handleKey = (e, pressed) => {
            if (!this.canInteract() && pressed) return;
            switch (e.code) {
                case 'KeyW':
                    this.moveState.forward = pressed;
                    break;
                case 'KeyS':
                    this.moveState.backward = pressed;
                    break;
                case 'KeyA':
                    this.moveState.left = pressed;
                    break;
                case 'KeyD':
                    this.moveState.right = pressed;
                    break;
                case 'Space':
                    if (pressed && this.canJump && this.isLocked) {
                        e.preventDefault();
                        this.jump();
                    }
                    break;
                case 'ShiftLeft':
                case 'ShiftRight':
                    this.isSprinting = pressed;
                    break;
                case 'KeyE':
                    if (pressed && this.isLocked) this.dash();
                    break;
                case 'Digit1':
                    if (pressed && this.isLocked) this.selectSlot('rifle');
                    break;
                case 'Digit2':
                    if (pressed && this.isLocked) this.selectSlot('shotgun');
                    break;
                case 'Digit3':
                    if (pressed && this.isLocked) this.selectSlot('grenade');
                    break;
                case 'Digit4':
                    if (pressed && this.isLocked) this.selectSlot('smg');
                    break;
                case 'KeyR':
                    if (pressed && this.isLocked) this.startReload();
                    break;
                case 'KeyG':
                    if (pressed && this.isLocked) this.throwGrenade();
                    break;
            }
        };
        document.addEventListener('keydown', (e) => handleKey(e, true));
        document.addEventListener('keyup', (e) => handleKey(e, false));

        document.addEventListener('mousedown', (e) => {
            if (e.button === 0 && this.isLocked && this.canInteract()) {
                if (this.currentSlot === 'grenade') {
                    this.throwGrenade();
                } else {
                    this.isFiring = true;
                }
            }
        });
        document.addEventListener('mouseup', (e) => {
            if (e.button === 0) this.isFiring = false;
        });

        document.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    jump() {
        this.velocity.y = CONFIG.jumpForce;
        this.canJump = false;
        this.audio.playJump();
    }

    dash() {
        const now = performance.now() / 1000;
        if (now - this.lastDash < CONFIG.dashCooldown) return;

        this.lastDash = now;
        const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        const dashDir = new THREE.Vector3();

        if (this.moveState.forward) dashDir.add(forward);
        if (this.moveState.backward) dashDir.sub(forward);
        if (this.moveState.right) dashDir.add(right);
        if (this.moveState.left) dashDir.sub(right);

        if (dashDir.lengthSq() === 0) {
            dashDir.copy(forward);
        } else {
            dashDir.normalize();
        }

        this.horizontalVel.addScaledVector(dashDir, CONFIG.dashForce);
        this.audio.playDash();
    }

    takeDamage(amount, flashCallback) {
        if (!this.isAlive) return;
        this.health = Math.max(0, this.health - amount);
        this.audio.playDamage();
        if (flashCallback) flashCallback();
        if (this.health <= 0) this.die();
    }

    die() {
        this.isAlive = false;
        this.isFiring = false;
        this.isReloading = false;
        clearTimeout(this._reloadTimeout);
        this.resetMagMeshes();
        this.audio.playDefeat();
    }

    heal(amount) {
        this.health = Math.min(this.maxHealth, this.health + amount);
    }

    getActiveViewmodel() {
        return this.weapons?.[this.currentSlot] || null;
    }

    fire() {
        if (this.currentSlot === 'grenade' || this.isReloading) return;

        const wCfg = CONFIG.weapons[this.currentSlot];
        if (!wCfg) return;

        const now = performance.now() / 1000;
        if (now - this.lastFireTime < wCfg.fireRate) return;

        if (this.ammo[this.currentSlot] <= 0) {
            this.lastFireTime = now;
            this.audio.playEmptyClick();
            this.startReload();
            return;
        }

        this.lastFireTime = now;
        this.ammo[this.currentSlot]--;

        this.audio.playShoot(this.currentSlot);
        if (this.onShotFired) this.onShotFired();

        const activeMesh = this.getActiveViewmodel();
        if (activeMesh) {
            if (!activeMesh.userData) {
                activeMesh.userData = { recoil: 0, targetRecoil: 0, flash: null };
            }
            activeMesh.userData.targetRecoil =
                this.currentSlot === 'shotgun' ? 0.65 : this.currentSlot === 'smg' ? 0.2 : 0.3;
        }

        const originPos = new THREE.Vector3();
        this.camera.getWorldPosition(originPos);
        const baseDir = new THREE.Vector3();
        this.camera.getWorldDirection(baseDir);

        const right = new THREE.Vector3();
        right.crossVectors(baseDir, new THREE.Vector3(0, 1, 0)).normalize();
        const up = new THREE.Vector3();
        up.crossVectors(right, baseDir).normalize();

        const muzzlePos = originPos.clone();
        muzzlePos.addScaledVector(baseDir, 0.8);
        muzzlePos.addScaledVector(right, 0.15);
        muzzlePos.addScaledVector(new THREE.Vector3(0, 1, 0), -0.1);

        for (let p = 0; p < wCfg.pellets; p++) {
            const dir = baseDir.clone();
            const spreadX = (Math.random() - 0.5) * wCfg.spread;
            const spreadY = (Math.random() - 0.5) * wCfg.spread;
            dir.addScaledVector(right, spreadX);
            dir.addScaledVector(up, spreadY);
            dir.normalize();

            const bullet = GeometryFactory.createBullet(
                wCfg.color,
                this.currentSlot === 'shotgun' ? 0.045 : this.currentSlot === 'smg' ? 0.04 : 0.06
            );
            bullet.position.copy(muzzlePos);
            bullet.userData = {
                velocity: dir.multiplyScalar(CONFIG.bulletSpeed),
                damage: wCfg.damage,
                life: this.currentSlot === 'shotgun' ? 0.45 : 2.0,
                isPlayerBullet: true,
            };
            this.scene.add(bullet);
            this.bullets.push(bullet);
        }

        this.showMuzzleFlash();

        if (this.ammo[this.currentSlot] === 0) {
            this.startReload();
        }
    }

    showMuzzleFlash() {
        const flash = this.getActiveViewmodel()?.userData?.flash;
        if (!flash || !flash.material) return;

        flash.material.opacity = 1;
        flash.scale.setScalar(0.5 + Math.random() * 0.5);
        flash.rotation.z = Math.random() * Math.PI * 2;
        clearTimeout(this._flashTimeout);
        this._flashTimeout = setTimeout(() => {
            if (flash && flash.material) {
                flash.material.opacity = 0;
            }
        }, 50);
    }

    updateWeapon(dt, moveSpeed) {
        const activeMesh = this.getActiveViewmodel();
        if (!activeMesh) return;

        if (!activeMesh.userData) {
            activeMesh.userData = { recoil: 0, targetRecoil: 0, flash: null, magMesh: null, magRestPos: null };
        }

        // Equip drop-in animation from above
        if (this.equipProgress < 1) {
            this.equipProgress = Math.min(1, this.equipProgress + dt / CONFIG.equipDuration);
        }
        const easedEquip = 1 - Math.pow(1 - this.equipProgress, 3);
        const dropOffsetY = (1 - easedEquip) * 0.52;
        const dropTiltX = (1 - easedEquip) * -0.45;

        // Reload animation: gun lifts slightly, magazine/ammo slides out & back in
        let reloadLiftY = 0;
        let reloadTiltX = 0;
        if (this.isReloading && this.reloadDuration > 0) {
            this.reloadRemaining = Math.max(0, this.reloadRemaining - dt);
            const t = 1 - this.reloadRemaining / this.reloadDuration;
            reloadLiftY = Math.sin(t * Math.PI) * 0.08;
            reloadTiltX = Math.sin(t * Math.PI) * 0.28;

            if (activeMesh.userData.magMesh && activeMesh.userData.magRestPos) {
                const rest = activeMesh.userData.magRestPos;
                // 0.0 -> 0.45: pull mag out; 0.45 -> 0.55: swap; 0.55 -> 1.0: seat mag back in
                let magPull = 0;
                if (t < 0.45) {
                    magPull = t / 0.45;
                } else if (t <= 0.55) {
                    magPull = 1;
                } else {
                    magPull = 1 - (t - 0.55) / 0.45;
                }
                activeMesh.userData.magMesh.position.set(
                    rest.x,
                    rest.y - magPull * 0.24,
                    rest.z + magPull * 0.08
                );
            }
        } else if (activeMesh.userData.magMesh && activeMesh.userData.magRestPos) {
            activeMesh.userData.magMesh.position.lerp(activeMesh.userData.magRestPos, 0.25);
        }

        const ud = activeMesh.userData;
        ud.recoil = THREE.MathUtils.lerp(ud.recoil ?? 0, ud.targetRecoil ?? 0, 1 - Math.exp(-dt * 25));
        ud.targetRecoil = THREE.MathUtils.lerp(ud.targetRecoil ?? 0, 0, 1 - Math.exp(-dt * 15));

        activeMesh.rotation.x = ud.recoil * 0.5 + reloadTiltX + dropTiltX;
        activeMesh.rotation.z = ud.recoil * 0.1;

        let bobX = 0;
        let bobY = 0;
        if (moveSpeed > 0.3 && this.canJump) {
            const normSpeed = Math.min(moveSpeed / CONFIG.playerSpeed, 1.7);
            this.weaponBob += dt * 11 * (this.isSprinting ? 1.35 : 1);
            bobX = Math.sin(this.weaponBob * 0.5) * 0.018 * normSpeed;
            bobY = -Math.abs(Math.sin(this.weaponBob)) * 0.022 * normSpeed;
        }

        const targetX = 0.25 + bobX;
        const targetY = -0.15 + bobY + reloadLiftY + dropOffsetY;

        activeMesh.position.x = THREE.MathUtils.lerp(activeMesh.position.x, targetX, 0.22);
        activeMesh.position.y = THREE.MathUtils.lerp(activeMesh.position.y, targetY, 0.22);

        activeMesh.position.x += this.targetSway.x;
        activeMesh.position.y += this.targetSway.y;
        this.targetSway.multiplyScalar(0.85);
    }

    updateGrenades(dt, colliders) {
        const now = performance.now() / 1000;
        if (this.grenades < 1 && now - this.lastGrenadeRefill >= CONFIG.grenade.cooldown) {
            this.grenades = 1;
        }

        const halfSize = CONFIG.arenaSize / 2 - 0.6;

        for (let i = this.activeGrenades.length - 1; i >= 0; i--) {
            const g = this.activeGrenades[i];
            g.fuseRemaining -= dt;

            g.velocity.y -= CONFIG.gravity * dt;
            g.mesh.position.addScaledVector(g.velocity, dt);
            g.mesh.rotation.x += dt * 9;
            g.mesh.rotation.z += dt * 7;

            if (g.mesh.position.y <= 0.14) {
                g.mesh.position.y = 0.14;
                g.velocity.y = Math.abs(g.velocity.y) * 0.35;
                g.velocity.x *= 0.68;
                g.velocity.z *= 0.68;
            }

            const prevX = g.mesh.position.x;
            const prevZ = g.mesh.position.z;
            resolveCircleColliders(g.mesh.position, 0.15, colliders);
            if (Math.abs(g.mesh.position.x - prevX) > 0.0001) g.velocity.x *= -0.45;
            if (Math.abs(g.mesh.position.z - prevZ) > 0.0001) g.velocity.z *= -0.45;

            if (g.mesh.position.x < -halfSize) {
                g.mesh.position.x = -halfSize;
                g.velocity.x *= -0.45;
            } else if (g.mesh.position.x > halfSize) {
                g.mesh.position.x = halfSize;
                g.velocity.x *= -0.45;
            }
            if (g.mesh.position.z < -halfSize) {
                g.mesh.position.z = -halfSize;
                g.velocity.z *= -0.45;
            } else if (g.mesh.position.z > halfSize) {
                g.mesh.position.z = halfSize;
                g.velocity.z *= -0.45;
            }

            if (g.fuseRemaining <= 0) {
                const blastPos = g.mesh.position.clone();
                this.scene.remove(g.mesh);
                this.activeGrenades.splice(i, 1);
                if (this.onGrenadeExplode) {
                    this.onGrenadeExplode(blastPos);
                }
            }
        }
    }

    update(dt, colliders) {
        if (!this.isAlive) return;

        this.yawObject.rotation.y = this.yaw;
        this.pitchObject.rotation.x = this.pitch;

        const speed = CONFIG.playerSpeed * (this.isSprinting ? CONFIG.sprintMultiplier : 1);
        const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        const wishDir = new THREE.Vector3();

        if (this.moveState.forward) wishDir.add(forward);
        if (this.moveState.backward) wishDir.sub(forward);
        if (this.moveState.right) wishDir.add(right);
        if (this.moveState.left) wishDir.sub(right);
        if (wishDir.lengthSq() > 0) wishDir.normalize();

        const accelRate = this.canJump ? 16 : 6;
        this.horizontalVel.x = THREE.MathUtils.lerp(this.horizontalVel.x, wishDir.x * speed, 1 - Math.exp(-dt * accelRate));
        this.horizontalVel.z = THREE.MathUtils.lerp(this.horizontalVel.z, wishDir.z * speed, 1 - Math.exp(-dt * accelRate));

        this.yawObject.position.x += this.horizontalVel.x * dt;
        this.yawObject.position.z += this.horizontalVel.z * dt;

        resolveCircleColliders(this.yawObject.position, CONFIG.playerRadius, colliders);

        const halfSize = CONFIG.arenaSize / 2 - 0.5 - CONFIG.playerRadius;
        this.yawObject.position.x = Math.max(-halfSize, Math.min(halfSize, this.yawObject.position.x));
        this.yawObject.position.z = Math.max(-halfSize, Math.min(halfSize, this.yawObject.position.z));

        this.velocity.y -= CONFIG.gravity * dt;
        this.yawObject.position.y += this.velocity.y * dt;

        if (this.yawObject.position.y <= 0) {
            this.yawObject.position.y = 0;
            this.velocity.y = 0;
            this.canJump = true;
        } else {
            this.canJump = false;
        }

        const moveSpeed = Math.hypot(this.horizontalVel.x, this.horizontalVel.z);
        let headBobY = 0;
        let headBobRoll = 0;

        if (moveSpeed > 0.3 && this.canJump) {
            const stepFreq = this.isSprinting ? 14 : 10.5;
            this.walkPhase += dt * stepFreq;
            headBobY = Math.abs(Math.sin(this.walkPhase)) * (this.isSprinting ? 0.065 : 0.045);
            headBobRoll = Math.sin(this.walkPhase * 0.5) * (this.isSprinting ? 0.012 : 0.008);

            const stepIndex = Math.floor(this.walkPhase / Math.PI);
            if (stepIndex !== this.lastStepIndex) {
                this.lastStepIndex = stepIndex;
                if (this.isLocked) {
                    this.audio.playStep(this.isSprinting);
                }
            }
        } else {
            this.walkPhase = 0;
        }

        this.camera.position.set(0, CONFIG.playerHeight + headBobY, 0);
        this.camera.rotation.z = headBobRoll;

        this.updateWeapon(dt, moveSpeed);
        this.updateGrenades(dt, colliders);

        if (this.isFiring) this.fire();

        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const bullet = this.bullets[i];
            bullet.position.addScaledVector(bullet.userData.velocity, dt);
            bullet.userData.life -= dt;
            if (bullet.userData.life <= 0) {
                this.scene.remove(bullet);
                this.bullets.splice(i, 1);
            }
        }
    }

    getPosition() {
        return this.yawObject.position.clone();
    }

    getDirection() {
        const dir = new THREE.Vector3();
        this.camera.getWorldDirection(dir);
        return dir;
    }

    getWorldPosition() {
        const pos = new THREE.Vector3();
        this.camera.getWorldPosition(pos);
        return pos;
    }
}

// ============================================
// AI BOT SYSTEM
// ============================================
class BotAI {
    constructor(bot, player, scene, audio, colliders, obstacleMeshes = []) {
        this.bot = bot;
        this.player = player;
        this.scene = scene;
        this.audio = audio;
        this.colliders = colliders;
        this.obstacleMeshes = obstacleMeshes;

        this.data = bot.userData;
        this.data.lastShot = -this.data.reactionTime;
        this.data.state = 'patrol';
        this.data.patrolPoint = this.getRandomPatrolPoint();
        this.data.flankDirection = Math.random() < 0.5 ? 1 : -1;
        this.data.lastPos.copy(bot.position);

        this.bullets = [];
    }

    getRandomPatrolPoint() {
        const halfSize = CONFIG.arenaSize / 2 - 5;
        return new THREE.Vector3(
            (Math.random() - 0.5) * halfSize * 2,
            0,
            (Math.random() - 0.5) * halfSize * 2
        );
    }

    findCoverPosition() {
        const playerPos = this.player.getPosition();
        const botPos = this.bot.position;
        let bestCover = null;
        let bestScore = -Infinity;

        this.scene.traverse((obj) => {
            if (obj.userData && obj.userData.isCover) {
                const coverPos = obj.position.clone();
                const distToBot = botPos.distanceTo(coverPos);
                const distToPlayer = playerPos.distanceTo(coverPos);
                const score = (distToPlayer - distToBot) * 0.5 - distToBot * 0.3;
                if (score > bestScore && distToBot < 20) {
                    bestScore = score;
                    bestCover = coverPos;
                }
            }
        });

        if (bestCover) {
            const toCover = bestCover.clone().sub(botPos).normalize();
            const right = new THREE.Vector3(-toCover.z, 0, toCover.x);
            return bestCover.clone().addScaledVector(right, this.data.flankDirection * 3);
        }
        return this.getRandomPatrolPoint();
    }

    canSeePlayer() {
        const botPos = this.bot.position.clone();
        botPos.y += 1.5;
        const playerPos = this.player.getPosition();
        playerPos.y += 1.0;

        const toPlayer = playerPos.clone().sub(botPos);
        const dist = toPlayer.length();
        if (dist > 45 || dist < 0.01) return false;

        const dir = toPlayer.normalize();
        const validMeshes = (this.obstacleMeshes || []).filter(
            (obj) => obj && typeof obj.raycast === 'function'
        );
        if (validMeshes.length === 0) return true;

        const ray = new THREE.Raycaster(botPos, dir, 0, Math.max(0.1, dist - 0.5));
        const intersects = ray.intersectObjects(validMeshes, true);
        return intersects.length === 0;
    }

    getFlankPosition() {
        const playerPos = this.player.getPosition();
        const botPos = this.bot.position;
        const toPlayer = playerPos.clone().sub(botPos).normalize();
        const right = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x);
        const flankDist = 15 + Math.random() * 10;
        return playerPos.clone().addScaledVector(right, this.data.flankDirection * flankDist);
    }

    updateWalkAnimation(dt, moveSpeed) {
        const { leftLeg, rightLeg, leftArm, rightArm } = this.data;
        if (!leftLeg || !rightLeg || !leftArm || !rightArm) return;

        if (moveSpeed > 0.25) {
            const strideFreq = Math.min(14, 6 + moveSpeed * 1.4);
            this.data.walkCycle += dt * strideFreq;
            const swing = Math.sin(this.data.walkCycle) * 0.65;
            const bounce = Math.abs(Math.cos(this.data.walkCycle)) * 0.045;

            leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, swing, 0.25);
            rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, -swing, 0.25);
            leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -swing * 0.6, 0.25);
            rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, swing * 0.25, 0.25);
            this.bot.position.y = bounce;
        } else {
            leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, 0.2);
            rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, 0.2);
            leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, 0, 0.2);
            rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, 0, 0.2);
            this.bot.position.y = THREE.MathUtils.lerp(this.bot.position.y, 0, 0.2);
        }
    }

    update(dt) {
        if (this.data.health <= 0) return;

        const beforePos = this.bot.position.clone();
        const playerPos = this.player.getPosition();
        const botPos = this.bot.position;
        const distToPlayer = botPos.distanceTo(playerPos);
        const canSee = this.canSeePlayer();

        switch (this.data.state) {
            case 'patrol':
                if (canSee || distToPlayer < 25) {
                    this.data.state = 'engage';
                    this.data.target = playerPos.clone();
                } else {
                    this.patrol(dt);
                }
                break;
            case 'engage':
                if (!canSee && distToPlayer > 30) {
                    this.data.state = 'flank';
                    this.data.flankDirection = Math.random() < 0.5 ? 1 : -1;
                } else if (distToPlayer < 8 && Math.random() < 0.02) {
                    this.data.state = 'takeCover';
                    this.data.coverTarget = this.findCoverPosition();
                } else {
                    this.engage(dt, canSee);
                }
                break;
            case 'flank':
                if (canSee) {
                    this.data.state = 'engage';
                } else {
                    this.flank(dt);
                }
                break;
            case 'takeCover':
                if (this.moveToTarget(dt, this.data.coverTarget || this.getRandomPatrolPoint(), 2)) {
                    this.data.state = 'engage';
                }
                break;
        }

        const actualSpeed = dt > 0 ? Math.hypot(botPos.x - beforePos.x, botPos.z - beforePos.z) / dt : 0;
        this.updateWalkAnimation(dt, actualSpeed);
        this.updateHealthBar();
        this.faceCamera();

        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const bullet = this.bullets[i];
            bullet.position.addScaledVector(bullet.userData.velocity, dt);
            bullet.userData.life -= dt;
            if (bullet.userData.life <= 0) {
                this.scene.remove(bullet);
                this.bullets.splice(i, 1);
            }
        }

        if (botPos.distanceTo(this.data.lastPos) < 0.05) {
            this.data.stuckTimer += dt;
            if (this.data.stuckTimer > 1.5) {
                this.data.flankDirection *= -1;
                this.data.state = 'flank';
                this.data.flankTarget = this.getFlankPosition();
                this.data.stuckTimer = 0;
            }
        } else {
            this.data.stuckTimer = 0;
        }
        this.data.lastPos.copy(botPos);
    }

    patrol(dt) {
        if (this.moveToTarget(dt, this.data.patrolPoint, 1)) {
            this.data.patrolPoint = this.getRandomPatrolPoint();
        }
    }

    engage(dt, canSee) {
        const playerPos = this.player.getPosition();
        const botPos = this.bot.position;
        const dist = botPos.distanceTo(playerPos);

        if (canSee && dist < 35) {
            const idealDist = 12 + Math.random() * 8;
            if (dist > idealDist + 2) {
                this.moveToTarget(dt, playerPos, 0.8);
            } else if (dist < idealDist - 2) {
                const away = botPos.clone().sub(playerPos).normalize();
                this.moveToTarget(dt, botPos.clone().addScaledVector(away, 3), 0.6);
            }
            this.shootAt(playerPos);
        } else if (this.data.target) {
            if (this.moveToTarget(dt, this.data.target, 1)) {
                this.data.target = null;
            }
        }
    }

    flank(dt) {
        if (!this.data.flankTarget) {
            this.data.flankTarget = this.getFlankPosition();
        }
        if (this.moveToTarget(dt, this.data.flankTarget, 1)) {
            this.data.flankTarget = null;
            this.data.state = 'engage';
        }
    }

    moveToTarget(dt, target, speedMult = 1) {
        if (!target) return true;
        const botPos = this.bot.position;
        const dir = target.clone().sub(botPos);
        dir.y = 0;
        const dist = dir.length();

        if (dist < 1.5) return true;

        dir.normalize();
        const moveSpeed = this.data.speed * speedMult * dt;
        const prevPos = botPos.clone();

        botPos.addScaledVector(dir, moveSpeed);
        resolveCircleColliders(botPos, 0.45, this.colliders);

        const halfSize = CONFIG.arenaSize / 2 - 1;
        botPos.x = Math.max(-halfSize, Math.min(halfSize, botPos.x));
        botPos.z = Math.max(-halfSize, Math.min(halfSize, botPos.z));
        botPos.y = 0;

        const targetRot = Math.atan2(dir.x, dir.z);
        this.bot.rotation.y = THREE.MathUtils.lerp(this.bot.rotation.y, targetRot, 0.15);

        if (botPos.distanceTo(prevPos) < moveSpeed * 0.25) {
            const right = new THREE.Vector3(-dir.z, 0, dir.x);
            botPos.addScaledVector(right, moveSpeed * this.data.flankDirection);
            resolveCircleColliders(botPos, 0.45, this.colliders);
            botPos.x = Math.max(-halfSize, Math.min(halfSize, botPos.x));
            botPos.z = Math.max(-halfSize, Math.min(halfSize, botPos.z));
            botPos.y = 0;
        }

        return false;
    }

    shootAt(targetPos) {
        const now = performance.now() / 1000;
        if (now - this.data.lastShot < CONFIG.botFireRate / Math.max(0.25, this.data.accuracy)) return;

        const botPos = this.bot.position.clone();
        botPos.y += 1.45;
        const aimPoint = targetPos.clone();
        aimPoint.y += 1.0;

        const dir = aimPoint.sub(botPos).normalize();
        const spread = (1 - this.data.accuracy) * 0.25;
        dir.x += (Math.random() - 0.5) * spread;
        dir.y += (Math.random() - 0.5) * spread * 0.5;
        dir.z += (Math.random() - 0.5) * spread;
        dir.normalize();

        this.data.lastShot = now;
        this.audio.playBotShoot();

        const flash = GeometryFactory.createBullet(0xef4444, 0.08);
        flash.position.copy(botPos).addScaledVector(dir, 0.65);
        flash.scale.setScalar(0.55);
        this.scene.add(flash);
        setTimeout(() => this.scene.remove(flash), 50);

        const bullet = GeometryFactory.createBullet(0xef4444, 0.07);
        bullet.position.copy(botPos);
        bullet.userData = {
            velocity: dir.clone().multiplyScalar(CONFIG.botBulletSpeed),
            damage: CONFIG.botBulletDamage,
            life: 3.0,
            isPlayerBullet: false,
        };
        this.scene.add(bullet);
        this.bullets.push(bullet);
    }

    takeDamage(amount) {
        this.data.health = Math.max(0, this.data.health - amount);
        if (this.data.health <= 0) {
            this.die();
            return true;
        }
        return false;
    }

    die() {
        this.bot.visible = false;
        if (this.data.healthBar) {
            this.data.healthBar.visible = false;
        }
        this.bullets.forEach((b) => this.scene.remove(b));
        this.bullets = [];
    }

    updateHealthBar() {
        const fill = this.data.healthFill;
        if (!fill) return;
        const percent = Math.max(0, this.data.health / this.data.maxHealth);
        fill.scale.x = Math.max(0.001, percent);
        fill.position.x = (percent - 1) * 0.55;
        fill.material.color.setHSL(percent * 0.33, 0.85, 0.45);
    }

    faceCamera() {
        if (!this.data.healthBar) return;
        const camPos = this.player.getWorldPosition();
        const barPos = this.data.healthBar.getWorldPosition(new THREE.Vector3());
        const dir = camPos.clone().sub(barPos).normalize();
        dir.y = 0;
        if (dir.lengthSq() > 0.0001) {
            this.data.healthBar.lookAt(barPos.clone().add(dir));
            this.data.healthBar.rotateY(Math.PI);
        }
    }
}

// ============================================
// MAIN GAME CLASS
// ============================================
class TacticalFPS {
    constructor() {
        this.renderer = null;
        this.scene = null;
        this.camera = null;
        this.weapons = {};
        this.player = null;
        this.bots = [];
        this.botAIs = [];
        this.colliders = [];
        this.obstacleMeshes = [];
        this.effects = [];
        this._roundTimeout = null;
        this._sideLoadoutEl = null;
        this._slotItems = {};

        this.audio = new AudioEngine();
        this.rankSystem = new RankSystem();

        this.gameState = 'menu';
        this.currentRound = 1;
        this.roundsWon = 0;
        this.roundsLost = 0;
        this.botsRemaining = 0;
        this.matchStats = { kills: 0, damageDealt: 0, damageTaken: 0, shotsFired: 0, shotsHit: 0 };

        this.clock = new THREE.Clock();

        this.initThreeJS();
        this.initUI();
        this.createArena();
        this.createWeapons();
        this.initPlayer();
        this.bindUIEvents();

        this.animate();
    }

    initThreeJS() {
        const canvas = document.getElementById('game-canvas');

        this.renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.05;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xeef2f7);
        this.scene.fog = new THREE.Fog(0xeef2f7, 45, 95);

        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 200);
        this.camera.position.set(0, CONFIG.playerHeight, 0);

        const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.15);
        hemiLight.position.set(0, 50, 0);
        this.scene.add(hemiLight);

        const sun = new THREE.DirectionalLight(0xfffdf9, 1.35);
        sun.position.set(28, 48, 22);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 2048;
        sun.shadow.mapSize.height = 2048;
        sun.shadow.camera.near = 1;
        sun.shadow.camera.far = 150;
        sun.shadow.camera.left = -40;
        sun.shadow.camera.right = 40;
        sun.shadow.camera.top = 40;
        sun.shadow.camera.bottom = -40;
        sun.shadow.bias = -0.0005;
        this.scene.add(sun);

        const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.45);
        fillLight.position.set(-24, 24, -20);
        this.scene.add(fillLight);

        window.addEventListener('resize', () => this.onResize());
    }

    createArena() {
        this.colliders = [];
        this.obstacleMeshes = [];

        const arena = GeometryFactory.createArena(CONFIG.arenaSize, CONFIG.wallHeight);
        this.scene.add(arena);

        const pillars = GeometryFactory.createPillars(
            CONFIG.pillarCount,
            CONFIG.arenaSize,
            CONFIG.wallHeight,
            this.colliders
        );
        this.scene.add(pillars);

        const covers = GeometryFactory.createCoverBlocks(
            CONFIG.coverBlockCount,
            CONFIG.arenaSize,
            this.colliders
        );
        this.scene.add(covers);

        this.scene.traverse((obj) => {
            if (obj.userData && (obj.userData.isWall || obj.userData.isCover)) {
                this.obstacleMeshes.push(obj);
            }
        });
    }

    createWeapons() {
        const rifle = GeometryFactory.createWeapon('rifle');
        rifle.position.set(0.25, -0.15, -0.4);
        this.camera.add(rifle);

        const shotgun = GeometryFactory.createWeapon('shotgun');
        shotgun.position.set(0.25, -0.15, -0.42);
        shotgun.visible = false;
        this.camera.add(shotgun);

        const grenade = GeometryFactory.createGrenadeViewmodel();
        grenade.position.set(0.25, -0.15, -0.38);
        grenade.visible = false;
        this.camera.add(grenade);

        const smg = GeometryFactory.createWeapon('smg');
        smg.position.set(0.25, -0.15, -0.36);
        smg.visible = false;
        this.camera.add(smg);

        this.weapons = { rifle, shotgun, grenade, smg };
    }

    initPlayer() {
        this.player = new PlayerController(
            this.camera,
            this.scene,
            this.audio,
            this.weapons,
            () => {
                this.matchStats.shotsFired++;
            },
            (blastPos) => this.detonateGrenade(blastPos)
        );
        this.player.canInteract = () => this.gameState === 'playing' && this.player && this.player.isAlive;
        this.scene.add(this.player.yawObject);
    }

    detonateGrenade(blastPos) {
        this.audio.playExplosion();

        const explosion = GeometryFactory.createExplosionEffect(blastPos, CONFIG.grenade.blastRadius);
        this.scene.add(explosion);
        this.effects.push(explosion);

        const burst = GeometryFactory.createHitEffect(blastPos, true);
        this.scene.add(burst);
        this.effects.push(burst);

        for (let j = this.bots.length - 1; j >= 0; j--) {
            const bot = this.bots[j];
            const ai = this.botAIs[j];
            if (!ai || ai.data.health <= 0 || !bot.visible) continue;

            const dist = bot.position.distanceTo(blastPos);
            if (dist <= CONFIG.grenade.blastRadius) {
                const dmgApplied = Math.min(ai.data.health, CONFIG.grenade.damage);
                const killed = ai.takeDamage(CONFIG.grenade.damage);

                this.matchStats.damageDealt += dmgApplied;
                if (killed) {
                    this.matchStats.kills++;
                    this.botsRemaining = Math.max(0, this.botsRemaining - 1);
                    this.updateBotsInfo();
                    this.audio.playKill();
                    this.showHitMarker(true);
                }
            }
        }
    }

    initUI() {
        this.updateRankDisplay();
        this.updateHUDRank();
        this.ensureSideLoadoutPanel();
    }

    ensureSideLoadoutPanel() {
        const hud = document.getElementById('hud');
        if (!hud || this._sideLoadoutEl) return;

        const panel = document.createElement('div');
        panel.id = 'side-loadout-panel';
        panel.style.cssText = [
            'position: fixed',
            'top: 50%',
            'right: 20px',
            'transform: translateY(-50%)',
            'display: flex',
            'flex-direction: column',
            'gap: 8px',
            'background: rgba(15, 23, 42, 0.82)',
            'backdrop-filter: blur(6px)',
            'padding: 12px',
            'border-radius: 10px',
            'border: 1px solid rgba(148, 163, 184, 0.35)',
            'font-family: monospace, sans-serif',
            'color: #f8fafc',
            'min-width: 175px',
            'pointer-events: none',
            'z-index: 20',
        ].join(';');

        const title = document.createElement('div');
        title.textContent = 'LOADOUT [R Reload / G Throw]';
        title.style.cssText = 'font-size: 10px; letter-spacing: 0.06em; color: #94a3b8; margin-bottom: 2px;';
        panel.appendChild(title);

        const slots = [
            { key: 'rifle', label: '1 · RIFLE' },
            { key: 'shotgun', label: '2 · SHOTGUN' },
            { key: 'grenade', label: '3 · GRENADE' },
            { key: 'smg', label: '4 · SMG' },
        ];

        slots.forEach((s) => {
            const row = document.createElement('div');
            row.style.cssText = [
                'display: flex',
                'justify-content: space-between',
                'align-items: center',
                'padding: 7px 10px',
                'border-radius: 6px',
                'font-size: 12px',
                'transition: all 0.15s ease',
                'border: 1px solid transparent',
            ].join(';');

            const nameSpan = document.createElement('span');
            nameSpan.textContent = s.label;
            nameSpan.style.fontWeight = '700';

            const valSpan = document.createElement('span');
            valSpan.style.fontWeight = '600';

            row.appendChild(nameSpan);
            row.appendChild(valSpan);
            panel.appendChild(row);

            this._slotItems[s.key] = { row, nameSpan, valSpan };
        });

        hud.appendChild(panel);
        this._sideLoadoutEl = panel;
    }

    updateSideLoadoutUI() {
        if (!this.player || !this._sideLoadoutEl) return;

        const active = this.player.currentSlot;
        const slotKeys = ['rifle', 'shotgun', 'grenade', 'smg'];

        slotKeys.forEach((key) => {
            const item = this._slotItems[key];
            if (!item) return;

            const isActive = active === key;
            item.row.style.background = isActive ? 'rgba(37, 99, 235, 0.35)' : 'rgba(30, 41, 59, 0.5)';
            item.row.style.borderColor = isActive ? '#60a5fa' : 'rgba(100, 116, 139, 0.25)';
            item.row.style.color = isActive ? '#ffffff' : '#cbd5e1';

            if (key === 'grenade') {
                item.valSpan.textContent = this.player.grenades > 0 ? 'x1' : '0';
                item.valSpan.style.color = this.player.grenades > 0 ? '#4ade80' : '#f87171';
            } else {
                const wCfg = CONFIG.weapons[key];
                const cur = this.player.ammo[key];
                const reloadingHere = isActive && this.player.isReloading;
                item.valSpan.textContent = reloadingHere ? 'RELOAD' : `${cur}/${wCfg.magSize}`;
                item.valSpan.style.color = reloadingHere ? '#fbbf24' : cur === 0 ? '#f87171' : '#f8fafc';
            }
        });
    }

    bindUIEvents() {
        document.getElementById('start-btn').addEventListener('click', () => this.startMatch());
        document.getElementById('resume-btn').addEventListener('click', () => this.resumeGame());
        document.getElementById('quit-btn').addEventListener('click', () => this.quitMatch());
        document.getElementById('next-match-btn').addEventListener('click', () => this.startMatch());

        document.addEventListener('keydown', (e) => {
            if (e.code === 'Escape') {
                if (this.gameState === 'playing') this.pauseGame();
                else if (this.gameState === 'paused') this.resumeGame();
            }
        });
    }

    requestCanvasLock() {
        const canvas = document.getElementById('game-canvas');
        if (canvas && !document.pointerLockElement && typeof canvas.requestPointerLock === 'function') {
            try {
                canvas.requestPointerLock();
            } catch {
                // Ignore pointer lock rejection if browser requires direct gesture
            }
        }
    }

    startMatch() {
        clearTimeout(this._roundTimeout);
        this.audio.resume();
        this.gameState = 'playing';
        this.currentRound = 1;
        this.roundsWon = 0;
        this.roundsLost = 0;
        this.matchStats = { kills: 0, damageDealt: 0, damageTaken: 0, shotsFired: 0, shotsHit: 0 };

        this.hideAllScreens();
        document.getElementById('hud').classList.remove('hidden');

        if (!this.player) {
            this.initPlayer();
        }
        this.player.weapons = this.weapons;
        this.player.resetLoadout();
        this.player.health = CONFIG.maxHealth;
        this.player.isAlive = true;
        this.player.yawObject.position.set(0, 0, 0);
        this.player.yaw = 0;
        this.player.pitch = 0;
        this.player.velocity.set(0, 0, 0);
        this.player.horizontalVel.set(0, 0, 0);
        this.camera.position.set(0, CONFIG.playerHeight, 0);
        this.camera.rotation.z = 0;
        this.updateHealthUI();
        this.updateSideLoadoutUI();

        this.startRound();
        this.requestCanvasLock();
    }

    startRound() {
        this.clearBotsAndBullets();
        this.player.resetLoadout();
        this.player.health = CONFIG.maxHealth;
        this.player.isAlive = true;
        this.player.yawObject.position.set(0, 0, 0);
        this.player.velocity.set(0, 0, 0);
        this.player.horizontalVel.set(0, 0, 0);
        this.updateHealthUI();
        this.updateSideLoadoutUI();

        this.botsRemaining = CONFIG.botCount;
        this.updateRoundInfo();
        this.updateBotsInfo();
        this.audio.playRoundStart();

        this.spawnBots();
    }

    clearBotsAndBullets() {
        this.bots.forEach((bot) => {
            this.scene.remove(bot);
            bot.traverse((obj) => {
                if (obj.geometry) obj.geometry.dispose();
                if (obj.material) obj.material.dispose();
            });
        });
        this.bots = [];

        this.botAIs.forEach((ai) => {
            ai.bullets.forEach((b) => this.scene.remove(b));
            ai.bullets = [];
        });
        this.botAIs = [];

        if (this.player) {
            this.player.bullets.forEach((b) => this.scene.remove(b));
            this.player.bullets = [];
            this.player.activeGrenades.forEach((g) => this.scene.remove(g.mesh));
            this.player.activeGrenades = [];
        }
    }

    spawnBots() {
        const botStats = this.rankSystem.getBotStats();
        const halfSize = CONFIG.arenaSize / 2 - 5;

        for (let i = 0; i < CONFIG.botCount; i++) {
            const bot = GeometryFactory.createBot(botStats);

            const angle = (i / CONFIG.botCount) * Math.PI * 2 + Math.random() * 0.5;
            const radius = halfSize * 0.75;
            const spawnPos = new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
            resolveCircleColliders(spawnPos, 0.6, this.colliders);
            bot.position.copy(spawnPos);

            this.scene.add(bot);
            this.bots.push(bot);

            const ai = new BotAI(bot, this.player, this.scene, this.audio, this.colliders, this.obstacleMeshes);
            this.botAIs.push(ai);
        }
    }

    endRound(won) {
        if (this.gameState !== 'playing') return;

        if (won) {
            this.roundsWon++;
            this.audio.playVictory();
        } else {
            this.roundsLost++;
            this.audio.playDefeat();
        }

        this.clearBotsAndBullets();

        if (this.currentRound >= CONFIG.roundsPerMatch || this.roundsWon >= 3 || this.roundsLost >= 3) {
            this.endMatch(this.roundsWon > this.roundsLost);
        } else {
            this.currentRound++;
            this._roundTimeout = setTimeout(() => {
                if (this.gameState === 'playing') {
                    this.startRound();
                }
            }, 2000);
        }
    }

    endMatch(won) {
        clearTimeout(this._roundTimeout);
        this.gameState = 'summary';
        if (document.pointerLockElement && document.exitPointerLock) {
            document.exitPointerLock();
        }

        this.hideAllScreens();
        document.getElementById('summary-screen').classList.add('active');
        document.getElementById('hud').classList.add('hidden');

        const rpChange = won ? WIN_RP : LOSE_RP;
        const oldRank = this.rankSystem.fullRank;

        this.rankSystem.addRP(rpChange);

        const newRank = this.rankSystem.fullRank;
        const rankObj = RANKS[this.rankSystem.rankIndex];
        const rpCapText = Number.isFinite(rankObj.rpPerDiv)
            ? `${this.rankSystem.rpInDivision} / ${rankObj.rpPerDiv} RP`
            : `${this.rankSystem.rpInDivision} RP`;

        const resultEl = document.getElementById('match-result');
        resultEl.textContent = won ? 'VICTORY' : 'DEFEAT';
        resultEl.style.color = won ? '#16a34a' : '#dc2626';

        const rpChangeEl = document.getElementById('rp-change');
        rpChangeEl.textContent = `${rpChange > 0 ? '+' : ''}${rpChange} RP`;
        rpChangeEl.className = 'rp-change ' + (won ? 'positive' : 'negative');

        document.getElementById('summary-rank-badge').textContent = newRank;
        document.getElementById('summary-rank-badge').className = 'rank-badge ' + this.rankSystem.rankColorClass;
        document.getElementById('summary-rp-fill').style.width = this.rankSystem.progressPercent + '%';
        document.getElementById('summary-rp-text').textContent = rpCapText;

        const accuracy =
            this.matchStats.shotsFired > 0
                ? Math.round((this.matchStats.shotsHit / this.matchStats.shotsFired) * 100)
                : 0;

        const statsHtml = `
            <div class="stat-row"><span class="stat-label">Rounds Won</span><span class="stat-value">${this.roundsWon} / ${CONFIG.roundsPerMatch}</span></div>
            <div class="stat-row"><span class="stat-label">Kills</span><span class="stat-value">${this.matchStats.kills}</span></div>
            <div class="stat-row"><span class="stat-label">Damage Dealt</span><span class="stat-value">${this.matchStats.damageDealt}</span></div>
            <div class="stat-row"><span class="stat-label">Damage Taken</span><span class="stat-value">${this.matchStats.damageTaken}</span></div>
            <div class="stat-row"><span class="stat-label">Accuracy</span><span class="stat-value">${accuracy}%</span></div>
            <div class="stat-row"><span class="stat-label">Rank Change</span><span class="stat-value">${oldRank} → ${newRank}</span></div>
        `;
        document.getElementById('match-stats').innerHTML = statsHtml;

        this.updateRankDisplay();
        this.updateHUDRank();
    }

    pauseGame() {
        if (this.gameState !== 'playing') return;
        this.gameState = 'paused';
        if (this.player) this.player.isFiring = false;
        document.getElementById('pause-screen').classList.add('active');
        document.getElementById('hud').classList.add('hidden');
        if (document.pointerLockElement && document.exitPointerLock) {
            document.exitPointerLock();
        }
    }

    resumeGame() {
        if (this.gameState !== 'paused') return;
        this.gameState = 'playing';
        this.hideAllScreens();
        document.getElementById('hud').classList.remove('hidden');
        this.requestCanvasLock();
    }

    quitMatch() {
        clearTimeout(this._roundTimeout);
        this.gameState = 'menu';
        if (document.pointerLockElement && document.exitPointerLock) {
            document.exitPointerLock();
        }
        this.hideAllScreens();
        document.getElementById('start-screen').classList.add('active');
        document.getElementById('hud').classList.add('hidden');

        this.clearBotsAndBullets();

        if (this.player) {
            this.player.isAlive = false;
            this.player.isFiring = false;
            this.player.isReloading = false;
            clearTimeout(this.player._reloadTimeout);
            this.player.resetMagMeshes();
        }
    }

    hideAllScreens() {
        document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    }

    updateRankDisplay() {
        const rankObj = RANKS[this.rankSystem.rankIndex];
        const rpCapText = Number.isFinite(rankObj.rpPerDiv)
            ? `${this.rankSystem.rpInDivision} / ${rankObj.rpPerDiv} RP`
            : `${this.rankSystem.rpInDivision} RP`;

        document.getElementById('start-rank-badge').textContent = this.rankSystem.fullRank;
        document.getElementById('start-rank-badge').className = 'rank-badge ' + this.rankSystem.rankColorClass;
        document.getElementById('start-rp-fill').style.width = this.rankSystem.progressPercent + '%';
        document.getElementById('start-rp-text').textContent = rpCapText;
    }

    updateHUDRank() {
        document.getElementById('hud-rank-badge').textContent = this.rankSystem.fullRank;
        document.getElementById('hud-rank-badge').className = 'rank-badge hud-rank ' + this.rankSystem.rankColorClass;
        document.getElementById('hud-rp-fill').style.width = this.rankSystem.progressPercent + '%';
    }

    updateRoundInfo() {
        document.getElementById('round-info').textContent = `ROUND ${this.currentRound} / ${CONFIG.roundsPerMatch}`;
    }

    updateBotsInfo() {
        document.getElementById('bots-info').textContent = `BOTS: ${this.botsRemaining} / ${CONFIG.botCount}`;
    }

    showHitMarker(isKill = false) {
        const container = document.getElementById('hitmarker-container');
        const hitmarker = document.createElement('div');
        hitmarker.className = 'hitmarker' + (isKill ? ' kill' : '');
        container.appendChild(hitmarker);
        setTimeout(() => hitmarker.remove(), 300);
    }

    showDamageFlash() {
        const flash = document.getElementById('damage-flash');
        flash.classList.add('active');
        setTimeout(() => flash.classList.remove('active'), 300);
    }

    updateHealthUI() {
        if (!this.player) return;
        const percent = (this.player.health / this.player.maxHealth) * 100;
        const fill = document.getElementById('health-fill');
        const value = document.getElementById('health-value');
        fill.style.width = percent + '%';
        value.textContent = Math.ceil(this.player.health);

        if (this.player.health <= 30) {
            fill.classList.add('low');
            value.classList.add('low');
        } else {
            fill.classList.remove('low');
            value.classList.remove('low');
        }
    }

    onResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        const delta = Math.min(this.clock.getDelta(), 0.1);

        if (this.gameState === 'playing' && this.player && this.player.isAlive) {
            this.player.update(delta, this.colliders);
            this.updateBots(delta);
            this.updateBullets(delta);
            this.updateEffects(delta);
            this.updateHealthUI();
            this.updateSideLoadoutUI();
            this.checkWinCondition();
        }

        this.renderer.render(this.scene, this.camera);
    }

    updateBots(delta) {
        for (let i = this.botAIs.length - 1; i >= 0; i--) {
            const ai = this.botAIs[i];
            if (!ai || ai.data.health <= 0) continue;
            ai.update(delta);
        }
    }

    updateBullets(delta) {
        if (!this.player) return;

        for (let i = this.player.bullets.length - 1; i >= 0; i--) {
            const bullet = this.player.bullets[i];
            let hit = false;

            for (let j = this.bots.length - 1; j >= 0; j--) {
                const bot = this.bots[j];
                const ai = this.botAIs[j];
                if (!ai || ai.data.health <= 0 || !bot.visible) continue;

                const botBox = new THREE.Box3().setFromCenterAndSize(
                    bot.position.clone().setY(bot.position.y + 1.05),
                    new THREE.Vector3(0.9, 2.1, 0.9)
                );
                if (botBox.containsPoint(bullet.position)) {
                    const isHeadshot = bullet.position.y > bot.position.y + 1.65;
                    const damage = bullet.userData.damage * (isHeadshot ? 2 : 1);
                    const appliedDamage = Math.min(ai.data.health, damage);
                    const killed = ai.takeDamage(damage);

                    this.matchStats.damageDealt += appliedDamage;
                    this.matchStats.shotsHit++;

                    const effect = GeometryFactory.createHitEffect(bullet.position.clone(), killed);
                    this.scene.add(effect);
                    this.effects.push(effect);

                    this.audio.playHit();
                    if (killed) this.audio.playKill();
                    this.showHitMarker(killed);

                    if (killed) {
                        this.matchStats.kills++;
                        this.botsRemaining = Math.max(0, this.botsRemaining - 1);
                        this.updateBotsInfo();
                    }

                    hit = true;
                    break;
                }
            }

            if (!hit && pointHitsCollider(bullet.position, this.colliders)) {
                hit = true;
                const spark = GeometryFactory.createHitEffect(bullet.position.clone());
                spark.children.forEach((c) => c.material.color.set(0xd97706));
                this.scene.add(spark);
                this.effects.push(spark);
            }

            if (hit) {
                this.scene.remove(bullet);
                this.player.bullets.splice(i, 1);
            }
        }

        for (const ai of this.botAIs) {
            if (!ai) continue;
            for (let i = ai.bullets.length - 1; i >= 0; i--) {
                const bullet = ai.bullets[i];
                const playerBox = new THREE.Box3().setFromCenterAndSize(
                    this.player.yawObject.position.clone().setY(this.player.yawObject.position.y + 0.85),
                    new THREE.Vector3(0.6, 1.7, 0.6)
                );

                if (playerBox.containsPoint(bullet.position)) {
                    this.player.takeDamage(bullet.userData.damage, () => this.showDamageFlash());
                    this.matchStats.damageTaken += bullet.userData.damage;

                    this.scene.remove(bullet);
                    ai.bullets.splice(i, 1);
                } else if (pointHitsCollider(bullet.position, this.colliders)) {
                    this.scene.remove(bullet);
                    ai.bullets.splice(i, 1);
                }
            }
        }
    }

    updateEffects(delta) {
        for (let i = this.effects.length - 1; i >= 0; i--) {
            const effect = this.effects[i];
            effect.userData.time += delta;

            if (effect.userData.isExplosion) {
                const progress = Math.min(1, effect.userData.time / effect.userData.maxTime);
                const radius = effect.userData.maxRadius * (0.2 + progress * 0.8);
                effect.userData.fireball.scale.setScalar(radius * 0.45);
                effect.userData.fireball.material.opacity = 0.75 * (1 - progress);
                effect.userData.shockwave.scale.setScalar(radius);
                effect.userData.shockwave.material.opacity = 0.8 * (1 - progress);

                if (progress >= 1) {
                    this.scene.remove(effect);
                    effect.traverse((obj) => {
                        if (obj.geometry) obj.geometry.dispose();
                        if (obj.material) obj.material.dispose();
                    });
                    this.effects.splice(i, 1);
                }
                continue;
            }

            effect.children.forEach((particle) => {
                particle.position.addScaledVector(particle.userData.velocity, delta);
                particle.userData.velocity.y -= 15 * delta;
                particle.userData.life -= delta;
                particle.material.opacity = Math.max(0, particle.userData.life / particle.userData.maxLife);
                particle.scale.multiplyScalar(0.98);
            });

            if (effect.userData.time > 1.5) {
                effect.children.forEach((p) => {
                    this.scene.remove(p);
                    if (p.geometry) p.geometry.dispose();
                    if (p.material) p.material.dispose();
                });
                this.scene.remove(effect);
                this.effects.splice(i, 1);
            }
        }
    }

    checkWinCondition() {
        if (this.botsRemaining <= 0) {
            this.endRound(true);
        } else if (!this.player.isAlive) {
            this.endRound(false);
        }
    }
}

// ============================================
// INITIALIZE GAME
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    window.game = new TacticalFPS();
});