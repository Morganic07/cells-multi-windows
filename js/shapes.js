import * as THREE from "three";

const DETAIL = 8;

function baseGrid() {
	const geometry = new THREE.IcosahedronGeometry(1, DETAIL);
	return geometry.index ? geometry.toNonIndexed() : geometry;
}

function makeGeodesicSphere() {
	return baseGrid();
}

function makeCube() {
	const geometry = baseGrid();
	const pos = geometry.getAttribute("position");
	const nrm = geometry.getAttribute("normal");
	const p = pos.array;
	const n = nrm.array;

	for (let i = 0; i < p.length; i += 3) {
		const m = Math.max(Math.abs(p[i]), Math.abs(p[i + 1]), Math.abs(p[i + 2])) || 1;
		p[i] /= m;
		p[i + 1] /= m;
		p[i + 2] /= m;
	}

	const ax = new THREE.Vector3();
	const bx = new THREE.Vector3();
	const cx = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	const fn = new THREE.Vector3();
	const centre = new THREE.Vector3();

	for (let i = 0; i < p.length; i += 9) {
		ax.set(p[i], p[i + 1], p[i + 2]);
		bx.set(p[i + 3], p[i + 4], p[i + 5]);
		cx.set(p[i + 6], p[i + 7], p[i + 8]);
		e1.subVectors(bx, ax);
		e2.subVectors(cx, ax);
		fn.crossVectors(e1, e2);
		centre.copy(ax).add(bx).add(cx).multiplyScalar(1 / 3);

		if (fn.lengthSq() < 1e-12) fn.copy(centre);
		fn.normalize();

		if (fn.dot(centre) < 0) fn.negate();

		for (let k = 0; k < 9; k += 3) {
			n[i + k] = fn.x;
			n[i + k + 1] = fn.y;
			n[i + k + 2] = fn.z;
		}
	}

	pos.needsUpdate = true;
	nrm.needsUpdate = true;
	geometry.computeBoundingSphere();
	return geometry;
}

const registry = {
	sphere: { label: "Sphère", build: makeGeodesicSphere },
	cube: { label: "Cube", build: makeCube },
};

export const BASE_SHAPE = "sphere";

export function hasShape(key) {
	return typeof key === "string" && Object.prototype.hasOwnProperty.call(registry, key);
}

export function createShapeGeometry(key = BASE_SHAPE) {
	const entry = hasShape(key) ? registry[key] : registry[BASE_SHAPE];
	return entry.build();
}

export function listShapes() {
	return Object.keys(registry).map((key) => ({ key, label: registry[key].label }));
}
