import { listShapes, hasShape, BASE_SHAPE } from "./shapes.js";

const TEXTE_SOMBRE = "#0a0a0a";
const TEXTE_CLAIR = "#f2f2f4";
const HEX_VALIDE = /^#[0-9a-fA-F]{6}$/;

const TEINTE_REPLI = "#2ba8ff";

function luminanceRelative(hex) {
	const canal = (v) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
	};
	const r = canal(parseInt(hex.slice(1, 3), 16));
	const g = canal(parseInt(hex.slice(3, 5), 16));
	const b = canal(parseInt(hex.slice(5, 7), 16));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(l1, l2) {
	return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function onAccent(hex) {
	if (typeof hex !== "string" || !HEX_VALIDE.test(hex)) return TEXTE_CLAIR;
	const L = luminanceRelative(hex);
	return contraste(L, luminanceRelative(TEXTE_SOMBRE)) >=
		contraste(L, luminanceRelative(TEXTE_CLAIR))
		? TEXTE_SOMBRE
		: TEXTE_CLAIR;
}

export function initControls({ tint, shape, onChange, onPanelToggle }) {
	const reglages = {
		tint: normalizeHex(tint, TEINTE_REPLI),
		shape: hasShape(shape) ? shape : BASE_SHAPE,
	};

	const conteneur = document.getElementById("control-console");
	const gear = document.getElementById("gear");
	const panel = document.getElementById("panel");
	const segments = document.getElementById("shape-segments");
	const picker = document.getElementById("tint-picker");
	const hexLabel = document.getElementById("tint-hex");
	const fpsReadout = document.getElementById("fps-readout");

	if (!conteneur || !gear || !panel || !segments || !picker || !hexLabel || !fpsReadout) {
		console.warn(
			"Panneau de contrôle : markup introuvable dans index.html, console désactivée."
		);
		return { getSettings: () => ({ ...reglages }), setFpsText: () => {} };
	}

	function notifier() {
		if (onChange) onChange({ ...reglages });
	}

	function appliquerTeinte() {
		const root = document.documentElement;
		root.style.setProperty("--sphere-tint", reglages.tint);
		root.style.setProperty("--on-accent", onAccent(reglages.tint));
		hexLabel.textContent = reglages.tint.toUpperCase();
		picker.value = reglages.tint;
	}

	picker.addEventListener("input", (event) => {
		reglages.tint = normalizeHex(event.target.value, reglages.tint);
		appliquerTeinte();
		notifier();
	});

	const boutons = listShapes().map(({ key, label }) => {
		const bouton = document.createElement("button");
		bouton.type = "button";
		bouton.textContent = label;
		bouton.dataset.shape = key;
		bouton.setAttribute("aria-pressed", key === reglages.shape ? "true" : "false");
		bouton.addEventListener("click", () => {
			if (reglages.shape === key) return;
			reglages.shape = key;

			appliquerForme();
			notifier();
		});
		segments.appendChild(bouton);
		return bouton;
	});

	function appliquerForme() {
		for (const bouton of boutons) {
			bouton.setAttribute(
				"aria-pressed",
				bouton.dataset.shape === reglages.shape ? "true" : "false"
			);
		}
	}

	function setOuvert(ouvert) {
		panel.classList.toggle("open", ouvert);
		gear.setAttribute("aria-expanded", ouvert ? "true" : "false");
		if (onPanelToggle) onPanelToggle(ouvert);
	}

	gear.addEventListener("click", (event) => {
		event.stopPropagation();
		setOuvert(!panel.classList.contains("open"));
	});

	document.addEventListener("click", (event) => {
		if (!conteneur.contains(event.target)) setOuvert(false);
	});

	conteneur.addEventListener("keydown", (event) => {
		if (event.key !== "Escape" || !panel.classList.contains("open")) return;
		setOuvert(false);
		gear.focus();
	});

	appliquerTeinte();
	appliquerForme();
	setOuvert(false);

	return {
		getSettings: () => ({ ...reglages }),

		setFpsText: (texte) => {
			fpsReadout.textContent = texte;
		},
	};
}

function normalizeHex(value, repli) {
	if (typeof value === "string" && HEX_VALIDE.test(value)) return value.toLowerCase();
	return typeof repli === "string" && HEX_VALIDE.test(repli) ? repli.toLowerCase() : TEINTE_REPLI;
}

export function isFromControls(event) {
	const cible = event.target;
	return !!(cible && cible.closest && cible.closest(".console"));
}
