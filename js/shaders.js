export const simplexNoise =  `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
	const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
	const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

	vec3 i  = floor(v + dot(v, C.yyy));
	vec3 x0 = v - i + dot(i, C.xxx);

	vec3 g = step(x0.yzx, x0.xyz);
	vec3 l = 1.0 - g;
	vec3 i1 = min(g.xyz, l.zxy);
	vec3 i2 = max(g.xyz, l.zxy);

	vec3 x1 = x0 - i1 + C.xxx;
	vec3 x2 = x0 - i2 + C.yyy;
	vec3 x3 = x0 - D.yyy;

	i = mod289(i);
	vec4 p = permute(permute(permute(
			i.z + vec4(0.0, i1.z, i2.z, 1.0))
			+ i.y + vec4(0.0, i1.y, i2.y, 1.0))
			+ i.x + vec4(0.0, i1.x, i2.x, 1.0));

	float n_ = 0.142857142857;
	vec3 ns = n_ * D.wyz - D.xzx;

	vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

	vec4 x_ = floor(j * ns.z);
	vec4 y_ = floor(j - 7.0 * x_);

	vec4 x = x_ * ns.x + ns.yyyy;
	vec4 y = y_ * ns.x + ns.yyyy;
	vec4 h = 1.0 - abs(x) - abs(y);

	vec4 b0 = vec4(x.xy, y.xy);
	vec4 b1 = vec4(x.zw, y.zw);

	vec4 s0 = floor(b0) * 2.0 + 1.0;
	vec4 s1 = floor(b1) * 2.0 + 1.0;
	vec4 sh = -step(h, vec4(0.0));

	vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
	vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

	vec3 p0 = vec3(a0.xy, h.x);
	vec3 p1 = vec3(a0.zw, h.y);
	vec3 p2 = vec3(a1.xy, h.z);
	vec3 p3 = vec3(a1.zw, h.w);

	vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
	p0 *= norm.x;
	p1 *= norm.y;
	p2 *= norm.z;
	p3 *= norm.w;

	vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
	m = m * m;
	return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

export const sphereVertexShader =  `
${simplexNoise}

uniform float uTime;
uniform float uRadius;
uniform vec3  uCenter;
uniform float uNoiseAmp;
uniform float uNoiseFreq;
uniform float uPointSize;

attribute vec3 aDir;
attribute float aSeed;

varying float vIntensity;

void main() {
	float ca = cos(uTime * 0.12);
	float sa = sin(uTime * 0.12);
	vec3 dir = vec3(
		aDir.x * ca - aDir.z * sa,
		aDir.y,
		aDir.x * sa + aDir.z * ca
	);

	float n = snoise(dir * uNoiseFreq + vec3(uTime * 0.35, uTime * 0.22, aSeed * 4.0));
	float n2 = snoise(dir * uNoiseFreq * 2.7 + vec3(-uTime * 0.5, aSeed, uTime * 0.3));

	float wisp = smoothstep(0.55, 1.0, aSeed) * max(n, 0.0) * 1.6;

	float r = uRadius * (1.0 + n * uNoiseAmp + n2 * uNoiseAmp * 0.35 + wisp);
	vec3 worldPos = uCenter + dir * r;

	vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
	gl_Position = projectionMatrix * mvPosition;

	vIntensity = 0.35 + 0.65 * abs(n) + 0.4 * wisp;

	gl_PointSize = uPointSize * (0.6 + 0.8 * aSeed);
}
`;

export const sphereFragmentShader =  `
uniform vec3 uColor;
varying float vIntensity;

void main() {
	vec2 uv = gl_PointCoord - 0.5;
	float d = length(uv);
	if (d > 0.5) discard;

	float alpha = smoothstep(0.5, 0.0, d);
	alpha *= alpha;

	gl_FragColor = vec4(uColor * vIntensity, alpha * 0.65);
}
`;

export const bridgeVertexShader =  `
${simplexNoise}

uniform float uTime;
uniform vec3  uCenterA;
uniform vec3  uCenterB;
uniform float uRadiusA;
uniform float uRadiusB;
uniform float uStrength;
uniform float uPointSize;

attribute float aT;
attribute float aSeed;

varying float vT;
varying float vFade;

void main() {
	vT = aT;

	vec3 axis = uCenterB - uCenterA;
	float len = max(length(axis), 0.0001);
	vec3 dir = axis / len;
	vec3 helper = abs(dir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
	vec3 u = normalize(cross(dir, helper));
	vec3 v = cross(dir, u);

	float flow = fract(aT + uTime * 0.15 * (aSeed > 0.5 ? 1.0 : -1.0));
	vec3 base = mix(uCenterA, uCenterB, flow);

	float profile = pow(sin(flow * 3.14159265), 0.8);
	float width = mix(uRadiusA, uRadiusB, flow) * 0.55 * profile * uStrength;

	float angle = aSeed * 6.2831853 + uTime * (0.6 + aSeed) + flow * 4.0;
	float n = snoise(vec3(flow * 3.0, aSeed * 8.0, uTime * 0.4));
	float radial = width * (0.25 + 0.75 * fract(aSeed * 7.31)) * (1.0 + n * 0.6);

	vec3 worldPos = base + (cos(angle) * u + sin(angle) * v) * radial;

	vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
	gl_Position = projectionMatrix * mvPosition;

	vFade = uStrength * profile;
	gl_PointSize = uPointSize * (0.5 + aSeed) * clamp(uStrength, 0.0, 1.0);
}
`;

export const bridgeFragmentShader =  `
uniform vec3 uColorA;
uniform vec3 uColorB;

varying float vT;
varying float vFade;

void main() {
	vec2 uv = gl_PointCoord - 0.5;
	float d = length(uv);
	if (d > 0.5) discard;

	float alpha = smoothstep(0.5, 0.0, d);
	alpha *= alpha * vFade * 0.55;

	vec3 color = mix(uColorA, uColorB, vT);

	gl_FragColor = vec4(color, alpha);
}
`;

export const glassVertexShader =  `
${simplexNoise}

uniform float uTime;
uniform float uWobble;
uniform float uMorph;

uniform vec3  uAxeVue;
uniform vec3  uSourisPlan;
uniform float uSourisForce;
uniform vec3  uVoisinPlan;
uniform float uVoisinForce;

attribute vec3 aPosTarget;
attribute vec3 aNrmTarget;

varying vec3 vObjDir;

varying vec3 vObjNormal;

varying vec3 vNM0;
varying vec3 vNM1;
varying vec3 vNM2;

float gfbm(vec3 p) {
	float s = 0.0, a = 0.5;
	for (int i = 0; i < 3; i++) { s += a * snoise(p); p = p * 2.0 + 1.3; a *= 0.5; }
	return s;
}

void creuser(vec3 base, vec3 plan, float force, float lC, float aC,
		inout vec3 pos, inout vec3 nrm) {
	if (force <= 0.001) return;

	vec3 perp = base - uAxeVue * dot(base, uAxeVue);
	vec3 ecart = perp - plan;
	float d = length(ecart);

	float creux = exp(-pow(d / lC, 2.0));
	pos += nrm * (-creux * aC) * force;

	float dHdd = (-aC) * creux * (-2.0 * d / (lC * lC)) * force;
	vec3 gd = ecart / max(d, 1e-4);
	nrm = normalize(nrm - (gd - nrm * dot(gd, nrm)) * dHdd);
}

void main() {
	vec3 basePos = mix(position, aPosTarget, uMorph);
	vec3 baseNrm = normalize(mix(normal, aNrmTarget, uMorph));

	vObjDir = normalize(basePos);

	float d = gfbm(vObjDir * 2.2 + vec3(0.0, 0.0, uTime * 0.5));
	vec3 displaced = basePos + baseNrm * d * uWobble;

	creuser(basePos, uSourisPlan, uSourisForce, 0.55, 0.32, displaced, baseNrm);
	creuser(basePos, uVoisinPlan, uVoisinForce, 1.15, 0.55, displaced, baseNrm);

	vObjNormal = baseNrm;

	vNM0 = normalMatrix[0];
	vNM1 = normalMatrix[1];
	vNM2 = normalMatrix[2];
	gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
}
`;

export const glassFragmentShader =  `
${simplexNoise}

uniform vec3  uTint;
uniform vec3  uTint2;
uniform vec3  uAxis;
uniform float uAlpha;
uniform float uVeines;
uniform float uLisere;
uniform float uTime;
uniform float uRipple;

uniform vec3  uAxeVue;
uniform vec3  uVoisinCentre;
uniform float uVoisinRayon;
uniform float uFusionVoisin;

varying vec3 vObjDir;
varying vec3 vObjNormal;
varying vec3 vNM0;
varying vec3 vNM1;
varying vec3 vNM2;

float gfbm(vec3 p) {
	float s = 0.0, a = 0.5;
	for (int i = 0; i < 3; i++) { s += a * snoise(p); p = p * 2.0 + 1.3; a *= 0.5; }
	return s;
}

void main() {
	vec3 dir = normalize(vObjDir);

	vec3 nrm = normalize(vObjNormal);

	vec3 sp = dir * uRipple + vec3(0.0, 0.0, uTime * 0.4);
	float e = 0.05;
	float n0 = gfbm(sp);
	vec3 grad = vec3(
		gfbm(sp + vec3(e, 0.0, 0.0)) - n0,
		gfbm(sp + vec3(0.0, e, 0.0)) - n0,
		gfbm(sp + vec3(0.0, 0.0, e)) - n0
	);
	vec3 objN = normalize(nrm - grad * 2.8);

	mat3 nm = mat3(vNM0, vNM1, vNM2);
	vec3 N = normalize(nm * objN);

	float ndv = abs(N.z);
	float fres = pow(1.0 - ndv, 3.0);

	vec3 R = reflect(vec3(0.0, 0.0, -1.0), N);
	float up = R.y * 0.5 + 0.5;
	vec3 env = mix(vec3(0.02, 0.04, 0.08), vec3(0.85, 0.92, 1.0), smoothstep(0.1, 0.95, up));
	env += vec3(1.0) * pow(max(dot(R, normalize(vec3(0.3, 0.8, 0.5))), 0.0), 40.0);

	float veins = pow(1.0 - abs(n0), 6.0);

	float g = clamp(dot(dir, normalize(uAxis)) * 0.5 + 0.5, 0.0, 1.0);
	vec3 tint = mix(uTint, uTint2, g);

	float a = mix(uAlpha, 1.0, fres);

	vec3 corps = tint * 0.12 + env * (0.2 + 0.8 * fres) * (tint * 1.4 + 0.15);

	float fondu = 1.0;
	if (uFusionVoisin > 0.001) {
		vec3 perpF = dir - uAxeVue * dot(dir, uAxeVue);
		float dN = length(perpF - uVoisinCentre);

		float dedans = 1.0 - smoothstep(uVoisinRayon - 0.30, uVoisinRayon + 0.18, dN);
		fondu = 1.0 - dedans * uFusionVoisin;
	}

	vec3 eclat = veins * tint * 1.3 * uVeines * mix(1.0, fondu, 0.45)
		+ vec3(1.0) * fres * 0.35 * uLisere * fondu;

	gl_FragColor = vec4(corps * a + eclat, a);
}
`;

export const auraVertexShader =  `
varying vec2 vUv;
void main() {
	vUv = uv;
	gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const auraFragmentShader =  `
${simplexNoise}

uniform float uMode;
uniform vec3  uTintA;
uniform vec3  uTintB;
uniform float uTime;
uniform float uIntensity;
uniform float uFusion;
uniform vec2  uPull;
uniform float uPullStrength;

uniform vec2  uSouris;
uniform float uSourisForce;

uniform vec2  uQuadSize;
uniform float uFuseRadius;

varying vec2 vUv;

float fbm(vec3 p) {
	float s = 0.0, a = 0.5;
	for (int i = 0; i < 3; i++) { s += a * snoise(p); p = p * 2.0 + 1.7; a *= 0.5; }
	return s;
}

void main() {
	vec2 p = vUv * 2.0 - 1.0;
	float t = uTime;
	vec3 col = vec3(0.0);

	if (uMode < 0.5) {
		vec2 pull = normalize(uPull + vec2(1e-4));
		float mag = uPullStrength;

		vec2 q = p - pull * mag * 0.70;

		float along = dot(q, pull);
		vec2 lateral = q - pull * along;
		q = pull * (max(along, 0.0) / (1.0 + mag * 1.25) + min(along, 0.0)) + lateral;

		vec2 versExt = q - uSouris;
		float dS = length(versExt);
		float pousse = uSourisForce * exp(-pow(dS / 0.50, 2.0));
		q += (versExt / max(dS, 1e-4)) * pousse * 0.20;

		float r = length(q);
		float ang = atan(q.y, q.x);

		float n = fbm(vec3(q * 1.3, t * 0.12));

		float swirl = ang + 2.0 / (r + 0.35) - t * 0.25 + n * 0.9;

		float f = sin(swirl * 2.0 + n * 1.2) * 0.7
			+ sin(swirl * 3.0 + r * 3.0 - t * 0.6) * 0.3;

		float core = pow(1.0 / (abs(f) + 0.14) * 0.16, 1.5);

		vec2 rn = r > 0.001 ? q / r : vec2(0.0);
		float vers = max(dot(rn, pull), 0.0);
		float reach = 0.5 + mag * vers * 0.95;

		float ringW = 0.32 * (1.0 - mag * 0.20);
		float ring = exp(-pow((r - reach) / ringW, 2.0)) * smoothstep(0.3, 0.5, r);

		float condense = mix(1.0, 0.55 + 1.00 * pow(vers, 1.6), mag);
		float cession = 1.0 - mag * 0.30;

		float evide = 1.0 - pousse * 0.30;
		float energy = core * ring * condense * cession * evide;

		float shim = 0.5 + 0.5 * sin(swirl * 1.5 + n * 2.0);
		vec3 base = mix(uTintA, uTintA * vec3(0.7, 0.85, 1.25) + 0.05, shim);
		col = base * energy * 1.4 + vec3(1.0) * pow(energy, 2.0) * 0.6;
		col *= (0.5 + uIntensity * 1.3);

		col *= smoothstep(1.0, 0.78, length(vUv * 2.0 - 1.0));
	} else if (uMode < 1.5) {
		float F = clamp(uFusion, 0.0, 1.0);
		float fz = smoothstep(0.02, 1.0, F);

		float d = length(vec2(p.x, p.y * 1.75));
		float nb = fbm(vec3(p * 2.0, t * 0.15));

		float coreB = 0.0;
		for (int i = 0; i < 3; i++) {
			float fi = float(i);
			float amp = 0.30 + 0.13 * fi;
			float yy = p.y + amp * sin(p.x * (3.0 + 0.8 * fi)
				+ nb * 2.0 - t * (0.8 + 0.28 * fi) + fi * 2.1);
			float ff = yy * (3.0 - 0.4 * fi);
			coreB += pow(1.0 / (abs(ff) + 0.26) * 0.26, 1.4) * (1.0 - 0.22 * fi);
		}

		coreB *= 0.5;

		float voile = exp(-p.y * p.y * 3.2) * (0.32 + 0.28 * nb);
		coreB += max(voile, 0.0) * 0.45;
		float envB = smoothstep(1.28, 0.05, d) * smoothstep(1.0, 0.70, abs(p.y));

		float gain = uIntensity * (1.0 + uIntensity * 1.2);
		float energyB = coreB * envB * gain * (1.0 - fz);
		vec3 baseB = mix(uTintA, uTintB, vUv.x);
		col = baseB * energyB * 2.3 + vec3(1.0) * pow(energyB, 2.0) * 0.9;

		if (F > 0.002) {
			float fs = smoothstep(0.0, 0.85, F);

			vec2 q = p * uQuadSize * 0.5 / max(uFuseRadius, 1.0);
			float r = length(q);
			vec2 rd = r > 1e-4 ? q / r : vec2(1.0, 0.0);
			float beat = pow(0.5 + 0.5 * sin(t * 1.6), 3.0);
			float breathe = 0.5 + 0.5 * sin(t * 0.9 + 1.3);
			float cr = (0.12 + 0.05 * beat) * (0.4 + 0.6 * fs);
			float coreN = exp(-pow(r / max(cr, 1e-3), 1.7));
			float j1 = fbm(vec3(rd * 2.4, t * 0.30 - r * 0.55));
			float j2 = fbm(vec3(rd * 5.3 + 13.0, t * 0.47 - r * 1.05));
			float gj = j1 + 0.55 * j2;
			float ribbons = pow(1.0 / (abs(gj) + 0.20) * 0.20, 2.2);
			float reach = (0.30 + 0.60 * fs) * (0.85 + 0.30 * beat);
			float jets = ribbons * smoothstep(cr * 0.35, cr * 1.35, r)
				* exp(-r / max(reach, 1e-3));
			float coronaR = cr * (2.1 + 0.75 * breathe);
			float corona = max(exp(-pow((r - coronaR) / max(cr * 1.15, 1e-3), 2.0))
				* (0.35 + 0.65 * beat) * (0.75 + 0.35 * gj), 0.0);
			float nova = (coreN * 1.15 + jets * 0.85 + corona * 0.55) * fs;
			float split = mix(clamp(0.5 + 0.5 * rd.x, 0.0, 1.0), 0.5, fs * 0.6);
			vec3 tintN = mix(uTintA, uTintB, split);
			col += tintN * nova * 1.4
				+ vec3(1.0, 0.96, 0.90) * pow(coreN * fs, 1.6) * 1.2
				+ vec3(1.0) * pow(jets * fs, 2.0) * 0.45;
		}

		col = min(col, vec3(4.0));
		col *= smoothstep(1.0, 0.86, max(abs(p.x), abs(p.y)));
	} else {
		float r = length(p);
		float ang = atan(p.y, p.x);

		float beat = 0.5 + 0.5 * sin(t * 1.1);
		float pulse = beat * beat;

		float w = fbm(vec3(p * 2.6, t * 0.35));
		float f = sin(ang * 3.0 + w * 3.2 + t * 0.7) * 0.6
			+ sin(r * 7.0 - t * 1.6 + w * 2.0) * 0.4;
		float fil = pow(1.0 / (abs(f) + 0.22) * 0.22, 2.0);

		fil *= smoothstep(0.04, 0.30, r);

		float cr = 0.18 + 0.07 * pulse;
		float coeur = exp(-pow(r / cr, 1.8));

		float confine = smoothstep(0.90, 0.45, r);

		float energie = (coeur * 1.6 + fil * 0.55 * (0.6 + 0.4 * pulse)) * confine;

		vec3 chaud = mix(uTintA, vec3(1.0), 0.7);
		col = uTintA * energie * 1.5
			+ chaud * pow(coeur * confine, 1.6) * (1.1 + 0.9 * pulse)
			+ vec3(1.0) * pow(fil * confine, 2.2) * 0.45;

		col *= uIntensity;
		col = min(col, vec3(4.0));
		col *= smoothstep(1.0, 0.82, r);
	}

	gl_FragColor = vec4(col, 1.0);
}
`;
