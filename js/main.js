import * as THREE from "three";
import WindowManager from "./WindowManager.js";
import { createShapeGeometry, hasShape, listShapes, BASE_SHAPE } from "./shapes.js";
import { createGlassMaterial, createAuraMaterial } from "./materials.js";
import { initControls, isFromControls } from "./controls.js";

const BRIDGE_AXIS = new THREE.Vector3(1, 0, 0);

const FALLOFF = 0.06;

const PALETTE = [
	new THREE.Color(0x2bff88),
	new THREE.Color(0xff2d55),
	new THREE.Color(0x2ba8ff),
	new THREE.Color(0xffc02b),
	new THREE.Color(0xb02bff),
];

let renderer, scene, camera, world;
let windowManager;
let initialized = false;

let panneau = null;

let lastFrame = 0;
let sceneOffset = { x: 0, y: 0 };
let sceneOffsetTarget = { x: 0, y: 0 };

let spheres = [];
let bridges = [];

const MORPH_DUREE = 0.4;

const PONT_LOIN = 3.8;
const PONT_PRES = 0.9;

const CREUX_DEBUT = 1.75;
const CREUX_CONTACT = 1.0;
const CREUX_FONDU = 0.45;

const FUSION_DEBUT = 1.08;
const FUSION_PLEINE = 0.92;

const CLE_REGLAGES = "multiWindow3d.reglages";

const MEMORISATION_DELAI_MS = 250;

const FORME_CIBLE_DEFAUT =
	(listShapes().find((f) => f.key !== BASE_SHAPE) || { key: BASE_SHAPE }).key;

const FPS_ECHANTILLON_MS = 500;

const fpsMeter = {
	visible: false,

	frames: 0,
	last: 0,
	instantane: 0,

	debut: 0,
	framesTotal: 0,
	minimum: null,
	masqueDepuis: 0,
	nbFenetres: 0,
};

const SOURIS_RAIDEUR_ENTREE = 60;
const SOURIS_RAIDEUR_SORTIE = 18;

const SOURIS_AMORTI = 6;
const SOURIS_MAX = 1.4;

const AURA_RAIDEUR = 8;

const AURA_AMORTI = 6;

const CREUX_TRAINEE = 12;

const POUSSE_GAIN = 0.55;

const POUSSE_RAPPEL = 12;
const POUSSE_AMORTI = 3.4;
const POUSSE_MAX = 45;

const HALO_RETARD = 2.0;

const SECOUSSE_GAIN = 0.9;

const SECOUSSE_VIT_MAX = 4000;

const SOURIS_VIT_AMORTI = 9;

const souris = {
	x: 0,
	y: 0,
	vx: 0,
	vy: 0,
	dedans: false,
	dernierMove: 0,
};

const _sourisVec = new THREE.Vector3();
const _sourisQuat = new THREE.Quaternion();
const _axeVue = new THREE.Vector3();

const today = new Date();
today.setHours(0, 0, 0, 0);
function getTime() {
	return (Date.now() - today.getTime()) / 1000.0;
}

function setupFpsMeter() {
	reinitialiserFpsMeter();

	document.addEventListener("visibilitychange", () => {
		const now = performance.now();
		if (document.visibilityState === "hidden") {
			fpsMeter.masqueDepuis = now;
			return;
		}
		if (!fpsMeter.masqueDepuis) return;
		fpsMeter.debut += now - fpsMeter.masqueDepuis;
		fpsMeter.masqueDepuis = 0;

		fpsMeter.last = now;
		fpsMeter.frames = 0;
	});

	window.addEventListener("keydown", (e) => {
		if (isFromControls(e)) return;

		if (e.ctrlKey || e.metaKey || e.altKey) return;

		if (e.key === "r" || e.key === "R") reinitialiserFpsMeter();
	});
}

function setupSouris() {
	window.addEventListener("pointermove", (e) => {
		const x = e.clientX + window.screenLeft;
		const y = e.clientY + window.screenTop;

		const now = performance.now();
		const dtm = souris.dernierMove
			? Math.min((now - souris.dernierMove) / 1000, 0.1)
			: 0;
		souris.dernierMove = now;
		if (dtm > 0.0005) {
			souris.vx += ((x - souris.x) / dtm - souris.vx) * 0.35;
			souris.vy += ((y - souris.y) / dtm - souris.vy) * 0.35;
		}

		souris.x = x;
		souris.y = y;
		souris.dedans = true;
	});

	document.addEventListener("pointerout", (e) => {
		if (!e.relatedTarget) souris.dedans = false;
	});
	window.addEventListener("blur", () => { souris.dedans = false; });
}

function appliquerSouris(sphere, dt) {
	const u = sphere.material.uniforms;

	const rayon = Math.max(sphere.radius, 1e-4);
	const nx = (souris.x - sphere.center.x - sphere.pousse.x) / rayon;
	const ny = (souris.y - sphere.center.y - sphere.pousse.y) / rayon;
	const rho = Math.hypot(nx, ny);

	const cible = souris.dedans
		? THREE.MathUtils.clamp((2.0 - rho) / 0.85, 0, 1)
		: 0;

	const surObjet = souris.dedans
		? THREE.MathUtils.clamp((1.1 - rho) / 0.25, 0, 1)
		: 0;

	if (dt > 0) {
		sphere.pousseVit.x += souris.vx * POUSSE_GAIN * surObjet * dt;
		sphere.pousseVit.y += souris.vy * POUSSE_GAIN * surObjet * dt;

		sphere.pousseVit.x -= sphere.pousse.x * POUSSE_RAPPEL * dt;
		sphere.pousseVit.y -= sphere.pousse.y * POUSSE_RAPPEL * dt;
		const frein = Math.exp(-POUSSE_AMORTI * dt);
		sphere.pousseVit.multiplyScalar(frein);

		sphere.pousse.x += sphere.pousseVit.x * dt;
		sphere.pousse.y += sphere.pousseVit.y * dt;

		const ecart = sphere.pousse.length();
		if (ecart > POUSSE_MAX) sphere.pousse.multiplyScalar(POUSSE_MAX / ecart);
	}

	sphere.centreRendu.set(
		sphere.center.x + sphere.pousse.x,
		sphere.center.y + sphere.pousse.y,
		sphere.center.z
	);

	if (dt > 0) {
		const rattrape = 1 - Math.exp(-HALO_RETARD * dt);
		sphere.poussHalo.x += (sphere.pousse.x - sphere.poussHalo.x) * rattrape;
		sphere.poussHalo.y += (sphere.pousse.y - sphere.poussHalo.y) * rattrape;
	}
	sphere.centreHalo.set(
		sphere.center.x + sphere.poussHalo.x,
		sphere.center.y + sphere.poussHalo.y,
		sphere.center.z
	);

	if (dt > 0) {
		const raideur = cible > sphere.sourisForce
			? SOURIS_RAIDEUR_ENTREE
			: SOURIS_RAIDEUR_SORTIE;
		sphere.sourisVit += (cible - sphere.sourisForce) * raideur * dt;
		sphere.sourisVit *= Math.exp(-SOURIS_AMORTI * dt);
		sphere.sourisForce = THREE.MathUtils.clamp(
			sphere.sourisForce + sphere.sourisVit * dt,
			0,
			SOURIS_MAX
		);
	}
	u.uSourisForce.value = sphere.sourisForce;

	if (!sphere.aCreuxPos) {
		sphere.creuxPos.set(nx, ny);
		sphere.aCreuxPos = true;
	} else if (dt > 0) {
		const suit = 1 - Math.exp(-CREUX_TRAINEE * dt);
		sphere.creuxPos.x += (nx - sphere.creuxPos.x) * suit;
		sphere.creuxPos.y += (ny - sphere.creuxPos.y) * suit;
	}

	if (dt > 0) {
		const hx = (souris.x - sphere.centreHalo.x) / rayon / 2.5;
		const hy = (souris.y - sphere.centreHalo.y) / rayon / 2.5;
		const frein = Math.exp(-AURA_AMORTI * dt);

		sphere.auraSourisVit.x += (hx - sphere.auraSouris.x) * AURA_RAIDEUR * dt;
		sphere.auraSourisVit.y += (hy - sphere.auraSouris.y) * AURA_RAIDEUR * dt;
		sphere.auraSourisVit.multiplyScalar(frein);
		sphere.auraSouris.x += sphere.auraSourisVit.x * dt;
		sphere.auraSouris.y += sphere.auraSourisVit.y * dt;

		sphere.auraForceVit += (cible - sphere.auraForce) * AURA_RAIDEUR * dt;
		sphere.auraForceVit *= frein;
		sphere.auraForce = Math.max(0, sphere.auraForce + sphere.auraForceVit * dt);
	}
	const halo = sphere.halo.material.uniforms;
	halo.uSouris.value.copy(sphere.auraSouris);
	halo.uSourisForce.value = sphere.auraForce;

	_sourisQuat.setFromEuler(sphere.mesh.rotation).invert();
	_axeVue.set(0, 0, 1).applyQuaternion(_sourisQuat);
	u.uAxeVue.value.copy(_axeVue);

	if (sphere.sourisForce < 0.001) return;

	_sourisVec.set(sphere.creuxPos.x, sphere.creuxPos.y, 0).applyQuaternion(_sourisQuat);
	u.uSourisPlan.value.copy(_sourisVec);
}

function majSouris(dt) {
	if (dt <= 0) return;
	const k = Math.exp(-SOURIS_VIT_AMORTI * dt);
	souris.vx *= k;
	souris.vy *= k;
}

function reinitialiserFpsMeter() {
	const now = performance.now();
	fpsMeter.frames = 0;
	fpsMeter.last = now;
	fpsMeter.debut = now;
	fpsMeter.framesTotal = 0;
	fpsMeter.instantane = 0;
	fpsMeter.minimum = null;
	fpsMeter.masqueDepuis = 0;
	if (panneau) panneau.setFpsText("mesure…");
}

function updateFpsMeter(windowCount) {
	fpsMeter.nbFenetres = windowCount;
	fpsMeter.frames++;
	fpsMeter.framesTotal++;

	const now = performance.now();
	const elapsed = now - fpsMeter.last;
	if (elapsed < FPS_ECHANTILLON_MS) return;

	fpsMeter.instantane = Math.round((fpsMeter.frames * 1000) / elapsed);
	fpsMeter.frames = 0;
	fpsMeter.last = now;

	fpsMeter.minimum =
		fpsMeter.minimum === null
			? fpsMeter.instantane
			: Math.min(fpsMeter.minimum, fpsMeter.instantane);

	rafraichirFpsMeter(windowCount);
}

function rafraichirFpsMeter(windowCount) {
	if (!fpsMeter.visible || !panneau) return;
	const now = performance.now();

	const duree = Math.max(now - fpsMeter.debut, 1);
	const moyenne = Math.round((fpsMeter.framesTotal * 1000) / duree);

	const min = fpsMeter.minimum === null ? "—" : fpsMeter.minimum;

	panneau.setFpsText(
		`${fpsMeter.instantane} fps  •  moy ${moyenne}  •  min ${min}\n` +
		`${windowCount} fenêtre(s)  •  ${(duree / 1000).toFixed(0)} s`
	);
}

if (document.visibilityState === "hidden") {
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState !== "hidden" && !initialized) init();
	});
} else {
	init();
}

function init() {
	initialized = true;

	setTimeout(() => {
		setupScene();
		setupFpsMeter();
		setupSouris();
		setupWindowManager();
		resize();
		updateWindowShape(false);
		render();
		window.addEventListener("resize", resize);
	}, 300);
}

function setupScene() {
	camera = new THREE.OrthographicCamera(
		0, window.innerWidth,
		0, window.innerHeight,
		-10000, 10000
	);
	camera.position.z = 2.5;

	scene = new THREE.Scene();
	scene.background = new THREE.Color(0x000000);

	world = new THREE.Group();
	scene.add(world);

	renderer = new THREE.WebGLRenderer({ antialias: true, depthBuffer: true });
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	renderer.setSize(window.innerWidth, window.innerHeight);
	document.body.appendChild(renderer.domElement);
}

function setupWindowManager() {
	windowManager = new WindowManager();
	windowManager.setWinShapeChangeCallback(() => updateWindowShape(true));
	windowManager.setWinChangeCallback(rebuildScene);

	windowManager.init({});

	const indexPalette = windowManager.getIndexPalette();

	const reglages = restaurerReglages(indexPalette);
	windowManager.setMetaData(reglages);

	memoriserReglages(reglages);

	windowManager.updateWindowsLocalStorage();

	rebuildScene();
	setupControls(indexPalette, reglages);
}

function teinteDefaut(indexPalette) {
	const index =
		Number.isInteger(indexPalette) && indexPalette > 0
			? (indexPalette - 1) % PALETTE.length
			: 0;
	return "#" + PALETTE[index].getHexString();
}

function setupControls(indexPalette, reglages) {
	panneau = initControls({
		tint: reglages.tint,
		shape: reglages.shape,

		onChange: (nouveaux) => {
			const valides = validerReglages(nouveaux, indexPalette);
			windowManager.setMetaData(valides);

			planifierMemorisation(valides);
		},

		onPanelToggle: (ouvert) => {
			fpsMeter.visible = ouvert;
			if (ouvert) rafraichirFpsMeter(fpsMeter.nbFenetres);
		},
	});
}

function validerReglages(brut, indexPalette) {
	const source = brut || {};
	return {
		shape: hasShape(source.shape) ? source.shape : BASE_SHAPE,

		tint:
			typeof source.tint === "string" && /^#[0-9a-fA-F]{6}$/.test(source.tint)
				? source.tint.toLowerCase()
				: teinteDefaut(indexPalette),
	};
}

function lireReglages(win) {
	return validerReglages(win && win.metaData, win && win.indexPalette);
}

function restaurerReglages(indexPalette) {
	let brut = null;
	try {
		const json = sessionStorage.getItem(CLE_REGLAGES);
		if (json) brut = JSON.parse(json);
	} catch (erreur) {
	}
	return validerReglages(brut, indexPalette);
}

function memoriserReglages(reglages) {
	try {
		sessionStorage.setItem(CLE_REGLAGES, JSON.stringify(reglages));
	} catch (erreur) {
	}
}

let memorisationEnAttente = null;

function planifierMemorisation(reglages) {
	clearTimeout(memorisationEnAttente);
	memorisationEnAttente = setTimeout(
		() => memoriserReglages(reglages),
		MEMORISATION_DELAI_MS
	);
}

function updateWindowShape(easing = true) {
	sceneOffsetTarget = { x: -window.screenLeft, y: -window.screenTop };
	if (!easing) sceneOffset = { ...sceneOffsetTarget };
}

function makeAura(mode, colorA, colorB) {
	const geometry = new THREE.PlaneGeometry(1, 1);
	const material = createAuraMaterial(mode, colorA, colorB);
	const mesh = new THREE.Mesh(geometry, material);
	mesh.frustumCulled = false;
	return { mesh, material };
}

function setMorphTarget(geometry, shapeKey) {
	if (geometry.userData.morphKey === shapeKey) return;
	const cible = createShapeGeometry(shapeKey);
	geometry.setAttribute("aPosTarget", cible.getAttribute("position"));
	geometry.setAttribute("aNrmTarget", cible.getAttribute("normal"));
	geometry.userData.morphKey = shapeKey;

	cible.dispose();
}

function makeSphere(color, shapeKey = BASE_SHAPE) {
	const geometry = createShapeGeometry(BASE_SHAPE);
	setMorphTarget(
		geometry,
		shapeKey === BASE_SHAPE ? FORME_CIBLE_DEFAUT : shapeKey
	);

	const material = createGlassMaterial(color);
	const mesh = new THREE.Mesh(geometry, material);
	mesh.frustumCulled = false;

	return {
		mesh,
		material,
		halo: makeAura(0, color, color),

		noyau: makeAura(2, color, color),
		center: new THREE.Vector3(),
		radius: 100,
		tint: color.clone(),
		tintHex: null,
		shapeKey: BASE_SHAPE,
		morphLin: 0,
		morphTo: 0,
		pull: new THREE.Vector2(),
		pullStrength: 0,
		auraSouris: new THREE.Vector2(9, 9),
		auraSourisVit: new THREE.Vector2(),
		auraForce: 0,
		auraForceVit: 0,
		creuxVoisin: 0,
		fusionVoisin: 0,
		creuxPos: new THREE.Vector2(),
		aCreuxPos: false,
		sourisForce: 0,
		sourisVit: 0,
		pousse: new THREE.Vector2(),
		pousseVit: new THREE.Vector2(),
		poussHalo: new THREE.Vector2(),
		centreRendu: new THREE.Vector3(),
		centreHalo: new THREE.Vector3(),
		centrePrec: new THREE.Vector3(),
		aCentrePrec: false,
	};
}

function makeBridge(colorA, colorB) {
	const aura = makeAura(1, colorA, colorB);
	return {
		mesh: aura.mesh,
		material: aura.material,
		strength: 0,
		fusion: 0,
	};
}

function rebuildScene() {
	for (const s of spheres) {
		world.remove(s.mesh);
		s.mesh.geometry.dispose();
		s.mesh.material.dispose();
		world.remove(s.halo.mesh);
		s.halo.mesh.geometry.dispose();
		s.halo.mesh.material.dispose();
		world.remove(s.noyau.mesh);
		s.noyau.mesh.geometry.dispose();
		s.noyau.mesh.material.dispose();
	}
	for (const b of bridges) {
		world.remove(b.mesh);
		b.mesh.geometry.dispose();
		b.mesh.material.dispose();
	}
	spheres = [];
	bridges = [];

	const wins = windowManager.getWindows();

	wins.forEach((win) => {
		const reglages = lireReglages(win);
		const color = new THREE.Color(reglages.tint);
		const sphere = makeSphere(color, reglages.shape);

		sphere.jeton = win.jeton;
		sphere.tintHex = reglages.tint;
		sphere.shapeKey = reglages.shape;

		sphere.morphTo = reglages.shape === BASE_SHAPE ? 0 : 1;
		sphere.morphLin = sphere.morphTo;
		sphere.material.userData.setMorph(sphere.morphTo);
		sphere.halo.material.uniforms.uTintA.value.copy(color);
		sphere.halo.material.uniforms.uTintB.value.copy(color);
		sphere.noyau.material.uniforms.uTintA.value.copy(color);
		sphere.noyau.material.uniforms.uTintB.value.copy(color);

		sphere.halo.mesh.renderOrder = 0;
		sphere.noyau.mesh.renderOrder = 2;
		sphere.mesh.renderOrder = 3;
		world.add(sphere.halo.mesh);
		world.add(sphere.noyau.mesh);
		world.add(sphere.mesh);
		spheres.push(sphere);
	});

	for (let i = 0; i < wins.length; i++) {
		for (let j = i + 1; j < wins.length; j++) {
			const colorA = new THREE.Color(lireReglages(wins[i]).tint);
			const colorB = new THREE.Color(lireReglages(wins[j]).tint);
			const bridge = makeBridge(colorA, colorB);
			bridge.jetonA = wins[i].jeton;
			bridge.jetonB = wins[j].jeton;

			bridge.mesh.renderOrder = 1;
			world.add(bridge.mesh);
			bridges.push(bridge);
		}
	}
}

function sphereFromWindow(win) {
	const center = new THREE.Vector3(
		win.shape.x + win.shape.w * 0.5,
		win.shape.y + win.shape.h * 0.5,
		0
	);
	const radius = Math.min(win.shape.w, win.shape.h) * 0.22;
	return { center, radius };
}

function render() {
	const t = getTime();

	const now = performance.now();
	const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.1) : 0;
	lastFrame = now;

	windowManager.update();

	majSouris(dt);

	sceneOffset.x += (sceneOffsetTarget.x - sceneOffset.x) * FALLOFF;
	sceneOffset.y += (sceneOffsetTarget.y - sceneOffset.y) * FALLOFF;
	world.position.x = sceneOffset.x;
	world.position.y = sceneOffset.y;

	const wins = windowManager.getWindows();

	if (wins.length !== spheres.length) rebuildScene();

	for (const sphere of spheres) {
		const win = wins.find((w) => w.jeton === sphere.jeton);
		if (!win) continue;

		const reglages = lireReglages(win);

		if (reglages.tint !== sphere.tintHex) {
			sphere.tintHex = reglages.tint;
			sphere.tint.set(reglages.tint);
			sphere.material.userData.setTint(sphere.tint);

			sphere.halo.material.uniforms.uTintA.value.copy(sphere.tint);
			sphere.halo.material.uniforms.uTintB.value.copy(sphere.tint);
			sphere.noyau.material.uniforms.uTintA.value.copy(sphere.tint);
			sphere.noyau.material.uniforms.uTintB.value.copy(sphere.tint);
		}

		if (reglages.shape !== sphere.shapeKey) {
			sphere.shapeKey = reglages.shape;
			if (reglages.shape !== BASE_SHAPE) {
				setMorphTarget(sphere.mesh.geometry, reglages.shape);
			}
			sphere.morphTo = reglages.shape === BASE_SHAPE ? 0 : 1;
		}

		if (dt > 0 && sphere.morphLin !== sphere.morphTo) {
			const pas = dt / MORPH_DUREE;
			const reste = sphere.morphTo - sphere.morphLin;
			sphere.morphLin += THREE.MathUtils.clamp(reste, -pas, pas);
		}
		const p = THREE.MathUtils.clamp(sphere.morphLin, 0, 1);
		sphere.material.userData.setMorph(p * p * (3 - 2 * p));

		const { center, radius } = sphereFromWindow(win);

		if (dt > 0 && sphere.aCentrePrec) {
			let vx = (center.x - sphere.centrePrec.x) / dt;
			let vy = (center.y - sphere.centrePrec.y) / dt;
			const v = Math.hypot(vx, vy);
			if (v > SECOUSSE_VIT_MAX) {
				vx *= SECOUSSE_VIT_MAX / v;
				vy *= SECOUSSE_VIT_MAX / v;
			}
			sphere.pousseVit.x -= vx * SECOUSSE_GAIN * dt;
			sphere.pousseVit.y -= vy * SECOUSSE_GAIN * dt;
		}
		sphere.centrePrec.copy(center);

		sphere.aCentrePrec = true;

		sphere.center.lerp(center, 0.12);
		sphere.radius += (radius - sphere.radius) * 0.1;

		appliquerSouris(sphere, dt);

		sphere.mesh.position.copy(sphere.centreRendu);
		sphere.mesh.scale.setScalar(sphere.radius);

		sphere.material.uniforms.uTime.value = t;

		sphere.mesh.rotation.set(t * 0.08, t * 0.2, 0);

		sphere.halo.mesh.position.copy(sphere.centreHalo);
		sphere.halo.mesh.scale.setScalar(sphere.radius * 5.0);
		sphere.halo.material.uniforms.uTime.value = t;
		sphere.halo.material.uniforms.uIntensity.value = 0.6;

		sphere.noyau.mesh.position.copy(sphere.centreRendu);
		sphere.noyau.mesh.scale.setScalar(sphere.radius * 2.0);
		sphere.noyau.material.uniforms.uTime.value = t;
		sphere.noyau.material.uniforms.uIntensity.value = 1.0;

		let pullX = 0, pullY = 0, pullStrength = 0, voisinRatio = Infinity;
		let voisinDist = 0, voisinRayon = 0;
		for (const other of spheres) {
			if (other === sphere) continue;
			const dx = other.center.x - sphere.center.x;
			const dy = other.center.y - sphere.center.y;
			const d = Math.hypot(dx, dy) || 1;
			const sumR = sphere.radius + other.radius;
			const s = THREE.MathUtils.clamp(
				1 - (d - sumR * PONT_PRES) / (sumR * PONT_LOIN - sumR * PONT_PRES),
				0,
				1
			);
			if (s > pullStrength) {
				pullStrength = s;
				pullX = dx / d;
				pullY = dy / d;
				voisinDist = d;
				voisinRayon = other.radius;

				voisinRatio = d / sumR;
			}
		}

		sphere.pull.x += (pullX - sphere.pull.x) * 0.10;
		sphere.pull.y += (pullY - sphere.pull.y) * 0.10;
		sphere.pullStrength += (pullStrength - sphere.pullStrength) * 0.10;

		sphere.halo.material.uniforms.uPull.value.copy(sphere.pull);
		sphere.halo.material.uniforms.uPullStrength.value = sphere.pullStrength;

		const approche = THREE.MathUtils.clamp(
			(CREUX_DEBUT - voisinRatio) / (CREUX_DEBUT - CREUX_CONTACT), 0, 1
		);
		const fusionne = THREE.MathUtils.clamp(
			(CREUX_CONTACT - voisinRatio) / (CREUX_CONTACT - CREUX_FONDU), 0, 1
		);
		const cibleVoisin = approche * (1 - fusionne);

		sphere.creuxVoisin += (cibleVoisin - sphere.creuxVoisin) * 0.10;

		const cibleFusion = THREE.MathUtils.clamp(
			(FUSION_DEBUT - voisinRatio) / (FUSION_DEBUT - FUSION_PLEINE), 0, 1
		);
		sphere.fusionVoisin += (cibleFusion - sphere.fusionVoisin) * 0.10;

		const uVerre = sphere.material.uniforms;
		uVerre.uVoisinForce.value = sphere.creuxVoisin;
		uVerre.uFusionVoisin.value = sphere.fusionVoisin;

		if (sphere.fusionVoisin > 0.001 && voisinDist > 0) {
			const rayonIci = Math.max(sphere.radius, 1e-4);
			_sourisQuat.setFromEuler(sphere.mesh.rotation).invert();
			_sourisVec
				.set(
					sphere.pull.x * (voisinDist / rayonIci),
					sphere.pull.y * (voisinDist / rayonIci),
					0
				)
				.applyQuaternion(_sourisQuat);
			uVerre.uVoisinCentre.value.copy(_sourisVec);
			uVerre.uVoisinRayon.value = voisinRayon / rayonIci;
		}

		if (sphere.creuxVoisin > 0.001) {
			_sourisQuat.setFromEuler(sphere.mesh.rotation).invert();
			_sourisVec
				.set(sphere.pull.x * 0.95, sphere.pull.y * 0.95, 0)
				.applyQuaternion(_sourisQuat);
			uVerre.uVoisinPlan.value.copy(_sourisVec);
		}
	}

	for (const bridge of bridges) {
		const winA = wins.find((w) => w.jeton === bridge.jetonA);
		const winB = wins.find((w) => w.jeton === bridge.jetonB);
		if (!winA || !winB) continue;

		const a = sphereFromWindow(winA);
		const b = sphereFromWindow(winB);

		const dist = a.center.distanceTo(b.center);
		const sumR = a.radius + b.radius;

		const far = sumR * PONT_LOIN;
		const near = sumR * PONT_PRES;
		const strength = THREE.MathUtils.clamp(
			1 - (dist - near) / (far - near),
			0,
			1
		);

		const fuseFar = sumR * PONT_PRES;
		const fuseNear = sumR * 0.3;
		const fusion = THREE.MathUtils.clamp(
			(fuseFar - dist) / (fuseFar - fuseNear),
			0,
			1
		);

		bridge.strength += (strength - bridge.strength) * 0.08;
		bridge.fusion += (fusion - bridge.fusion) * 0.08;
		const s = bridge.strength;

		const axis = new THREE.Vector3().subVectors(b.center, a.center);
		const dist2 = Math.max(axis.length(), 0.0001);
		axis.divideScalar(dist2);

		const mid = new THREE.Vector3()
			.addVectors(a.center, b.center)
			.multiplyScalar(0.5);

		const width = Math.min((a.radius + b.radius) * 1.25, dist2 * 0.85);

		bridge.mesh.position.copy(mid);
		bridge.mesh.quaternion.setFromUnitVectors(BRIDGE_AXIS, axis);

		const fu = bridge.fusion;
		const span = sumR * 3.0;
		const sx = Math.max(dist2, span * fu);
		const sy = Math.max(width, span * fu);

		bridge.mesh.scale.set(sx, sy, 1);

		const u = bridge.material.uniforms;

		const objA = spheres.find((obj) => obj.jeton === bridge.jetonA);
		const objB = spheres.find((obj) => obj.jeton === bridge.jetonB);
		if (objA) u.uTintA.value.copy(objA.tint);
		if (objB) u.uTintB.value.copy(objB.tint);

		u.uTime.value = t;
		u.uIntensity.value = s;
		u.uFusion.value = fu;
		u.uQuadSize.value.set(sx, sy);
		u.uFuseRadius.value = Math.max(sumR * 0.5, 1);
	}

	updateFpsMeter(wins.length);
	renderer.render(scene, camera);
	requestAnimationFrame(render);
}

function resize() {
	const width = window.innerWidth;
	const height = window.innerHeight;

	camera.left = 0;
	camera.right = width;
	camera.top = 0;
	camera.bottom = height;
	camera.updateProjectionMatrix();

	renderer.setSize(width, height);
}
