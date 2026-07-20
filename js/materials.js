import * as THREE from "three";
import {
	glassVertexShader,
	glassFragmentShader,
	auraVertexShader,
	auraFragmentShader,
} from "./shaders.js";

export function createGlassMaterial(tint, tint2 = tint) {
	const material = new THREE.ShaderMaterial({
		uniforms: {
			uTint: { value: tint.clone() },
			uTint2: { value: tint2.clone() },
			uAxis: { value: new THREE.Vector3(1, 0, 0) },

			uAlpha: { value: 0.035 },

			uVeines: { value: 0.22 },
			uLisere: { value: 0.55 },
			uTime: { value: 0 },
			uWobble: { value: 0.06 },
			uRipple: { value: 3.0 },
			uMorph: { value: 0 },

			uAxeVue: { value: new THREE.Vector3(0, 0, 1) },
			uSourisPlan: { value: new THREE.Vector3() },
			uSourisForce: { value: 0 },
			uVoisinPlan: { value: new THREE.Vector3() },
			uVoisinForce: { value: 0 },
			uVoisinCentre: { value: new THREE.Vector3(99, 0, 0) },
			uVoisinRayon: { value: 1 },
			uFusionVoisin: { value: 0 },
		},
		vertexShader: glassVertexShader,
		fragmentShader: glassFragmentShader,
		transparent: true,
		depthWrite: false,

		side: THREE.DoubleSide,

		blending: THREE.CustomBlending,
		blendSrc: THREE.OneFactor,
		blendDst: THREE.OneMinusSrcAlphaFactor,
		blendEquation: THREE.AddEquation,
		blendSrcAlpha: THREE.OneFactor,
		blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
	});

	material.userData.setTint = (color) => {
		material.uniforms.uTint.value.copy(color);
		material.uniforms.uTint2.value.copy(color);
	};

	material.userData.setMorph = (value) => {
		material.uniforms.uMorph.value = Math.min(1, Math.max(0, value));
	};

	return material;
}

export function createAuraMaterial(mode, tintA, tintB = tintA) {
	return new THREE.ShaderMaterial({
		uniforms: {
			uMode: { value: mode },
			uTintA: { value: tintA.clone() },
			uTintB: { value: tintB.clone() },
			uTime: { value: 0 },
			uIntensity: { value: 0 },
			uFusion: { value: 0 },
			uPull: { value: new THREE.Vector2(0, 0) },
			uPullStrength: { value: 0 },
			uSouris: { value: new THREE.Vector2(9, 9) },
			uSourisForce: { value: 0 },

			uQuadSize: { value: new THREE.Vector2(1, 1) },
			uFuseRadius: { value: 1.0 },
		},
		vertexShader: auraVertexShader,
		fragmentShader: auraFragmentShader,
		transparent: true,
		depthWrite: false,
		depthTest: false,
		side: THREE.DoubleSide,
		blending: THREE.AdditiveBlending,
	});
}
