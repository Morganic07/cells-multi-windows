const STORAGE_KEY = "windows";
const COUNT_KEY = "windowCount";
const STALE_MS = 3000;

function creerJeton() {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
		return crypto.randomUUID();
	}

	return (
		"f-" +
		Date.now().toString(36) +
		"-" +
		Math.random().toString(36).slice(2, 10) +
		Math.random().toString(36).slice(2, 10)
	);
}

export default class WindowManager {
	#windows = [];
	#jeton = null;
	#indexPalette = 0;
	#winData = null;
	#ferme = false;
	#winShapeChangeCallback = null;
	#winChangeCallback = null;

	constructor() {
		window.addEventListener("storage", (event) => {
			if (event.key === STORAGE_KEY) {
				const newWindows = this.#filtrerValides(
					JSON.parse(event.newValue || "[]")
				);
				const changed = this.#didWindowsChange(this.#windows, newWindows);
				this.#windows = newWindows;
				if (changed && this.#winChangeCallback) this.#winChangeCallback();
			}
		});

		window.addEventListener("pagehide", (event) => {
			if (!event.persisted) this.#ferme = true;
			const index = this.getWindowIndexFromJeton(this.#jeton);
			if (index >= 0) {
				this.#windows.splice(index, 1);
				this.updateWindowsLocalStorage();
			}
		});

		window.addEventListener("pageshow", (event) => {
			if (!event.persisted) return;
			this.#ferme = false;

			this.#assurerInscription();
			this.#windows = this.#pruneStale(this.#windows);
			this.updateWindowsLocalStorage();
		});
	}

	#didWindowsChange(pWins, nWins) {
		if (pWins.length !== nWins.length) return true;
		for (let i = 0; i < pWins.length; i++) {
			if (pWins[i].jeton !== nWins[i].jeton) return true;
		}
		return false;
	}

	init(metaData = {}) {
		this.#windows = this.#filtrerValides(
			JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]")
		);
		this.#windows = this.#pruneStale(this.#windows);

		this.#jeton = creerJeton();

		this.#indexPalette = parseInt(localStorage.getItem(COUNT_KEY) || "0", 10) + 1;
		localStorage.setItem(COUNT_KEY, String(this.#indexPalette));

		this.#winData = {
			jeton: this.#jeton,
			indexPalette: this.#indexPalette,
			shape: this.getWinShape(),
			metaData: metaData,
			t: Date.now(),
		};

		this.#windows.push(this.#winData);
		this.updateWindowsLocalStorage();
	}

	getWinShape() {
		return {
			x: window.screenLeft,
			y: window.screenTop,
			w: window.innerWidth,
			h: window.innerHeight,
		};
	}

	getWindowIndexFromJeton(jeton) {
		return this.#windows.findIndex((w) => w.jeton === jeton);
	}

	#pruneStale(windows) {
		const now = Date.now();
		return windows.filter((w) => now - (w.t || 0) < STALE_MS);
	}

	#filtrerValides(windows) {
		if (!Array.isArray(windows)) return [];
		return windows.filter((w) => w && typeof w.jeton === "string");
	}

	#assurerInscription() {
		if (!this.#winData) return { index: -1, reinscrit: false };

		let index = this.getWindowIndexFromJeton(this.#jeton);
		if (index >= 0) return { index, reinscrit: false };
		if (this.#ferme) return { index: -1, reinscrit: false };

		this.#winData.t = Date.now();
		this.#windows.push(this.#winData);
		return { index: this.#windows.length - 1, reinscrit: true };
	}

	updateWindowsLocalStorage() {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(this.#windows));
	}

	update() {
		const currShape = this.getWinShape();
		const prevShape = this.#winData.shape;

		const moved =
			currShape.x !== prevShape.x ||
			currShape.y !== prevShape.y ||
			currShape.w !== prevShape.w ||
			currShape.h !== prevShape.h;

		this.#winData.t = Date.now();

		const { index, reinscrit } = this.#assurerInscription();
		if (index >= 0) {
			this.#windows[index].shape = currShape;
			this.#windows[index].t = this.#winData.t;

			this.#windows[index].metaData = this.#winData.metaData;

			this.#windows[index].indexPalette = this.#indexPalette;
		}

		const pruned = this.#pruneStale(this.#windows);
		const someoneDied = pruned.length !== this.#windows.length;
		this.#windows = pruned;

		if (moved) {
			this.#winData.shape = currShape;
			if (this.#winShapeChangeCallback) this.#winShapeChangeCallback();
		}

		if ((someoneDied || reinscrit) && this.#winChangeCallback) {
			this.#winChangeCallback();
		}

		this.updateWindowsLocalStorage();
	}

	setWinShapeChangeCallback(callback) {
		this.#winShapeChangeCallback = callback;
	}

	setWinChangeCallback(callback) {
		this.#winChangeCallback = callback;
	}

	getWindows() {
		return this.#windows;
	}

	setMetaData(metaData = {}) {
		this.#winData.metaData = metaData;

		const { index, reinscrit } = this.#assurerInscription();
		if (index >= 0) this.#windows[index].metaData = metaData;

		if (reinscrit) {
			this.#windows = this.#pruneStale(this.#windows);
			this.updateWindowsLocalStorage();
			if (this.#winChangeCallback) this.#winChangeCallback();
		}
	}

	getThisWindowData() {
		return this.#winData;
	}

	getIndexPalette() {
		return this.#indexPalette;
	}
}
