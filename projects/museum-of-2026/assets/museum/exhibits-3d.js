/* =========================================================================
   THE MUSEUM OF 2026 — TRUE 3D SCULPTED OBJECTS & LIVE ANIMATED SCENES
   Zero-dependency WebGL 1.0 engine: 8 sculpted 3D objects + 4 live 3D scenes
   ========================================================================= */
(function (global) {
  'use strict';

  /* ----------------------------- 4x4 Matrix Math ------------------------- */
  const M4 = {
    id() {
      const m = new Float32Array(16);
      m[0] = m[5] = m[10] = m[15] = 1;
      return m;
    },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
          o[c * 4 + r] =
            a[0 * 4 + r] * b[c * 4 + 0] +
            a[1 * 4 + r] * b[c * 4 + 1] +
            a[2 * 4 + r] * b[c * 4 + 2] +
            a[3 * 4 + r] * b[c * 4 + 3];
        }
      }
      return o;
    },
    perspective(fovY, aspect, near, far) {
      const f = 1 / Math.tan(fovY * 0.5);
      const nf = 1 / (near - far);
      const o = new Float32Array(16);
      o[0] = f / aspect;
      o[5] = f;
      o[10] = (far + near) * nf;
      o[11] = -1;
      o[14] = (2 * far * near) * nf;
      return o;
    },
    lookAt(eye, target, up) {
      let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
      let zl = Math.hypot(zx, zy, zz) || 1;
      zx /= zl; zy /= zl; zz /= zl;
      let xx = up[1] * zz - up[2] * zy;
      let xy = up[2] * zx - up[0] * zz;
      let xz = up[0] * zy - up[1] * zx;
      let xl = Math.hypot(xx, xy, xz) || 1;
      xx /= xl; xy /= xl; xz /= xl;
      const yx = zy * xz - zz * xy;
      const yy = zz * xx - zx * xz;
      const yz = zx * xy - zy * xx;
      const o = new Float32Array(16);
      o[0] = xx; o[4] = xy; o[8]  = xz; o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
      o[1] = yx; o[5] = yy; o[9]  = yz; o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
      o[2] = zx; o[6] = zy; o[10] = zz; o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
      o[15] = 1;
      return o;
    },
    trs(pos, rot, scl) {
      const cx = Math.cos(rot[0]), sx = Math.sin(rot[0]);
      const cy = Math.cos(rot[1]), sy = Math.sin(rot[1]);
      const cz = Math.cos(rot[2]), sz = Math.sin(rot[2]);
      // R = Ry * Rx * Rz
      const r00 = cy * cz + sy * sx * sz;
      const r01 = cx * sz;
      const r02 = -sy * cz + cy * sx * sz;
      const r10 = -cy * sz + sy * sx * cz;
      const r11 = cx * cz;
      const r12 = sy * sz + cy * sx * cz;
      const r20 = sy * cx;
      const r21 = -sx;
      const r22 = cy * cx;
      const o = new Float32Array(16);
      o[0] = r00 * scl[0]; o[1] = r01 * scl[0]; o[2]  = r02 * scl[0];
      o[4] = r10 * scl[1]; o[5] = r11 * scl[1]; o[6]  = r12 * scl[1];
      o[8] = r20 * scl[2]; o[9] = r21 * scl[2]; o[10] = r22 * scl[2];
      o[12] = pos[0]; o[13] = pos[1]; o[14] = pos[2]; o[15] = 1;
      return o;
    },
    normalMat3(m) {
      const a00 = m[0], a01 = m[1], a02 = m[2];
      const a10 = m[4], a11 = m[5], a12 = m[6];
      const a20 = m[8], a21 = m[9], a22 = m[10];
      const b01 = a22 * a11 - a12 * a21;
      const b11 = -a22 * a10 + a12 * a20;
      const b21 = a21 * a10 - a11 * a20;
      let det = a00 * b01 + a01 * b11 + a02 * b21;
      if (Math.abs(det) < 1e-8) det = 1;
      det = 1 / det;
      return new Float32Array([
        b01 * det, (-a22 * a01 + a02 * a21) * det, (a12 * a01 - a02 * a11) * det,
        b11 * det, (a22 * a00 - a02 * a20) * det, (-a12 * a00 + a02 * a10) * det,
        b21 * det, (-a21 * a00 + a01 * a20) * det, (a11 * a00 - a01 * a10) * det
      ]);
    }
  };

  /* --------------------------- Geometry Builders ------------------------- */
  function computeNormals(pos, idx) {
    const nrm = new Float32Array(pos.length);
    for (let i = 0; i < idx.length; i += 3) {
      const i0 = idx[i] * 3, i1 = idx[i + 1] * 3, i2 = idx[i + 2] * 3;
      const ux = pos[i1] - pos[i0], uy = pos[i1 + 1] - pos[i0 + 1], uz = pos[i1 + 2] - pos[i0 + 2];
      const vx = pos[i2] - pos[i0], vy = pos[i2 + 1] - pos[i0 + 1], vz = pos[i2 + 2] - pos[i0 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      nrm[i0] += nx; nrm[i0 + 1] += ny; nrm[i0 + 2] += nz;
      nrm[i1] += nx; nrm[i1 + 1] += ny; nrm[i1 + 2] += nz;
      nrm[i2] += nx; nrm[i2 + 1] += ny; nrm[i2 + 2] += nz;
    }
    for (let i = 0; i < nrm.length; i += 3) {
      const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1;
      nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l;
    }
    return nrm;
  }

  const Geo = {
    sphere(rx, ry, rz, segU, segV) {
      segU = segU || 24; segV = segV || 16;
      const pos = [], nrm = [], uv = [], idx = [];
      for (let v = 0; v <= segV; v++) {
        const phi = (v / segV) * Math.PI;
        const sp = Math.sin(phi), cp = Math.cos(phi);
        for (let u = 0; u <= segU; u++) {
          const th = (u / segU) * Math.PI * 2;
          const st = Math.sin(th), ct = Math.cos(th);
          const nx = sp * st, ny = cp, nz = sp * ct;
          pos.push(nx * rx, ny * ry, nz * rz);
          const l = Math.hypot(nx / rx, ny / ry, nz / rz) || 1;
          nrm.push((nx / rx) / l, (ny / ry) / l, (nz / rz) / l);
          uv.push(u / segU, v / segV);
        }
      }
      for (let v = 0; v < segV; v++) {
        for (let u = 0; u < segU; u++) {
          const a = v * (segU + 1) + u;
          const b = a + segU + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
    },

    box(w, h, d) {
      const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
      const faces = [
        // front (+z)
        { n: [0, 0, 1], v: [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]] },
        // back (-z)
        { n: [0, 0, -1], v: [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]] },
        // right (+x)
        { n: [1, 0, 0], v: [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]] },
        // left (-x)
        { n: [-1, 0, 0], v: [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]] },
        // top (+y)
        { n: [0, 1, 0], v: [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]] },
        // bottom (-y)
        { n: [0, -1, 0], v: [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]] }
      ];
      const pos = [], nrm = [], uv = [], idx = [];
      faces.forEach((f, fi) => {
        const base = fi * 4;
        f.v.forEach((p, pi) => {
          pos.push(p[0], p[1], p[2]);
          nrm.push(f.n[0], f.n[1], f.n[2]);
          uv.push(pi === 1 || pi === 2 ? 1 : 0, pi === 2 || pi === 3 ? 0 : 1);
        });
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      });
      return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
    },

    cylinder(rTop, rBot, h, segs, openEnded) {
      segs = segs || 24;
      const pos = [], nrm = [], uv = [], idx = [];
      const hh = h * 0.5;
      const slope = (rBot - rTop) / h;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const a = u * Math.PI * 2;
        const sa = Math.sin(a), ca = Math.cos(a);
        const nl = Math.hypot(sa, slope, ca) || 1;
        // top ring
        pos.push(sa * rTop, hh, ca * rTop);
        nrm.push(sa / nl, slope / nl, ca / nl);
        uv.push(u, 0);
        // bottom ring
        pos.push(sa * rBot, -hh, ca * rBot);
        nrm.push(sa / nl, slope / nl, ca / nl);
        uv.push(u, 1);
      }
      for (let i = 0; i < segs; i++) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
      if (!openEnded) {
        if (rTop > 1e-4) {
          const c = pos.length / 3;
          pos.push(0, hh, 0); nrm.push(0, 1, 0); uv.push(0.5, 0.5);
          for (let i = 0; i <= segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            pos.push(Math.sin(a) * rTop, hh, Math.cos(a) * rTop);
            nrm.push(0, 1, 0);
            uv.push(0.5 + Math.sin(a) * 0.5, 0.5 + Math.cos(a) * 0.5);
          }
          for (let i = 0; i < segs; i++) idx.push(c, c + 1 + i, c + 2 + i);
        }
        if (rBot > 1e-4) {
          const c = pos.length / 3;
          pos.push(0, -hh, 0); nrm.push(0, -1, 0); uv.push(0.5, 0.5);
          for (let i = 0; i <= segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            pos.push(Math.sin(a) * rBot, -hh, Math.cos(a) * rBot);
            nrm.push(0, -1, 0);
            uv.push(0.5 + Math.sin(a) * 0.5, 0.5 + Math.cos(a) * 0.5);
          }
          for (let i = 0; i < segs; i++) idx.push(c, c + 2 + i, c + 1 + i);
        }
      }
      return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
    },

    /* Lathe geometry with optional radial pleats & elliptical cross-section */
    lathe(profile, segs, opts) {
      segs = segs || 36;
      opts = opts || {};
      const scaleZ = opts.scaleZ || 1;
      const pleatCount = opts.pleats || 0;
      const pleatAmp = opts.pleatAmp || 0;
      const pos = [], uv = [], idx = [];
      const rows = profile.length;
      for (let r = 0; r < rows; r++) {
        const pt = profile[r];
        const radBase = pt[0], y = pt[1];
        const vCoord = r / (rows - 1);
        const pleatWeight = pt[2] != null ? pt[2] : vCoord;
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          const a = u * Math.PI * 2;
          const pleat = pleatCount ? Math.sin(a * pleatCount) * pleatAmp * pleatWeight : 0;
          const rad = Math.max(0.001, radBase + pleat);
          pos.push(Math.sin(a) * rad, y, Math.cos(a) * rad * scaleZ);
          uv.push(u, vCoord);
        }
      }
      for (let r = 0; r < rows - 1; r++) {
        for (let i = 0; i < segs; i++) {
          const a = r * (segs + 1) + i;
          const b = a + segs + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const posArr = new Float32Array(pos);
      const idxArr = new Uint16Array(idx);
      return { pos: posArr, nrm: computeNormals(posArr, idxArr), uv: new Float32Array(uv), idx: idxArr };
    },

    torus(R, r, segU, segV, arc) {
      segU = segU || 28; segV = segV || 14; arc = arc || Math.PI * 2;
      const pos = [], nrm = [], uv = [], idx = [];
      for (let u = 0; u <= segU; u++) {
        const th = (u / segU) * arc;
        const ct = Math.cos(th), st = Math.sin(th);
        for (let v = 0; v <= segV; v++) {
          const ph = (v / segV) * Math.PI * 2;
          const cp = Math.cos(ph), sp = Math.sin(ph);
          const x = (R + r * cp) * ct;
          const y = (R + r * cp) * st;
          const z = r * sp;
          pos.push(x, y, z);
          nrm.push(cp * ct, cp * st, sp);
          uv.push(u / segU, v / segV);
        }
      }
      for (let u = 0; u < segU; u++) {
        for (let v = 0; v < segV; v++) {
          const a = u * (segV + 1) + v;
          const b = a + segV + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
    },

    tube(points, radFn, segR) {
      segR = segR || 12;
      const pos = [], nrm = [], uv = [], idx = [];
      const n = points.length;
      for (let i = 0; i < n; i++) {
        const p = points[i];
        const prev = points[Math.max(0, i - 1)];
        const next = points[Math.min(n - 1, i + 1)];
        let tx = next[0] - prev[0], ty = next[1] - prev[1], tz = next[2] - prev[2];
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;
        let upx = 0, upy = 1, upz = 0;
        if (Math.abs(ty) > 0.92) { upx = 1; upy = 0; }
        let bx = ty * upz - tz * upy, by = tz * upx - tx * upz, bz = tx * upy - ty * upx;
        const bl = Math.hypot(bx, by, bz) || 1;
        bx /= bl; by /= bl; bz /= bl;
        const nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx;
        const t = i / Math.max(1, n - 1);
        const rad = typeof radFn === 'function' ? radFn(t) : radFn;
        for (let j = 0; j <= segR; j++) {
          const a = (j / segR) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const vx = bx * ca + nx * sa;
          const vy = by * ca + ny * sa;
          const vz = bz * ca + nz * sa;
          pos.push(p[0] + vx * rad, p[1] + vy * rad, p[2] + vz * rad);
          nrm.push(vx, vy, vz);
          uv.push(j / segR, t);
        }
      }
      for (let i = 0; i < n - 1; i++) {
        for (let j = 0; j < segR; j++) {
          const a = i * (segR + 1) + j;
          const b = a + segR + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
    },

    /* Faceted 3D beveled five-pointed star */
    star3D(points, rOuter, rInner, depth) {
      const pos = [], nrm = [], uv = [], idx = [];
      const ring = [];
      for (let i = 0; i < points * 2; i++) {
        const a = Math.PI * 0.5 + (i * Math.PI) / points;
        const r = i % 2 === 0 ? rOuter : rInner;
        ring.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      function addTri(a, b, c) {
        const base = pos.length / 3;
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        [a, b, c].forEach(p => {
          pos.push(p[0], p[1], p[2]);
          nrm.push(nx, ny, nz);
          uv.push(0.5 + p[0] / (rOuter * 2), 0.5 - p[1] / (rOuter * 2));
        });
        idx.push(base, base + 1, base + 2);
      }
      const frontApex = [0, 0, depth];
      const backApex = [0, 0, -depth];
      const edgeZ = depth * 0.14;
      for (let i = 0; i < ring.length; i++) {
        const p0 = ring[i];
        const p1 = ring[(i + 1) % ring.length];
        addTri(frontApex, [p0[0], p0[1], edgeZ], [p1[0], p1[1], edgeZ]);
        addTri(backApex, [p1[0], p1[1], -edgeZ], [p0[0], p0[1], -edgeZ]);
        // crisp side bevel rim
        addTri([p0[0], p0[1], edgeZ], [p0[0], p0[1], -edgeZ], [p1[0], p1[1], edgeZ]);
        addTri([p0[0], p0[1], -edgeZ], [p1[0], p1[1], -edgeZ], [p1[0], p1[1], edgeZ]);
      }
      return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
    },

    /* Procedural heightmap terrain grid */
    terrain(w, d, segX, segZ, heightFn) {
      const pos = [], uv = [], idx = [];
      for (let z = 0; z <= segZ; z++) {
        const tz = z / segZ;
        const pz = (tz - 0.5) * d;
        for (let x = 0; x <= segX; x++) {
          const tx = x / segX;
          const px = (tx - 0.5) * w;
          const py = heightFn(px, pz, tx, tz);
          pos.push(px, py, pz);
          uv.push(tx, tz);
        }
      }
      for (let z = 0; z < segZ; z++) {
        for (let x = 0; x < segX; x++) {
          const a = z * (segX + 1) + x;
          const b = a + segX + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const posArr = new Float32Array(pos);
      const idxArr = new Uint16Array(idx);
      return { pos: posArr, nrm: computeNormals(posArr, idxArr), uv: new Float32Array(uv), idx: idxArr };
    },

    /* Curved double-sided plane / petal / leaf */
    leaf(len, wid, arch) {
      const segL = 10, segW = 4;
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= segL; i++) {
        const t = i / segL;
        const halfW = Math.sin(t * Math.PI) * wid * 0.5 * (1 - t * 0.15);
        const y = t * len;
        const z = Math.sin(t * Math.PI) * arch;
        for (let j = 0; j <= segW; j++) {
          const s = j / segW;
          const x = (s - 0.5) * 2 * halfW;
          const cup = -Math.abs(s - 0.5) * halfW * 0.28;
          pos.push(x, y, z + cup);
          uv.push(s, t);
        }
      }
      for (let i = 0; i < segL; i++) {
        for (let j = 0; j < segW; j++) {
          const a = i * (segW + 1) + j;
          const b = a + segW + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const posArr = new Float32Array(pos);
      const idxArr = new Uint16Array(idx);
      return { pos: posArr, nrm: computeNormals(posArr, idxArr), uv: new Float32Array(uv), idx: idxArr };
    }
  };

  /* -------------------------- Procedural Textures ------------------------ */
  function makeCanvasTex(gl, w, h, drawFn, repeat) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    drawFn(ctx, w, h);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    const isPOT = (w & (w - 1)) === 0 && (h & (h - 1)) === 0;
    if (isPOT) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    return tex;
  }

  function hexRgb(hex) {
    const h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  }

  /* ------------------------------ Shaders -------------------------------- */
  const MESH_VS = `
    attribute vec3 aPos;
    attribute vec3 aNrm;
    attribute vec2 aUv;
    uniform mat4 uMVP;
    uniform mat4 uModel;
    uniform mat3 uNormalMat;
    varying vec3 vNrm;
    varying vec3 vWorld;
    varying vec2 vUv;
    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorld = wp.xyz;
      vNrm = normalize(uNormalMat * aNrm);
      vUv = aUv;
      gl_Position = uMVP * vec4(aPos, 1.0);
    }
  `;

  const MESH_FS = `
    precision mediump float;
    varying vec3 vNrm;
    varying vec3 vWorld;
    varying vec2 vUv;
    uniform vec3 uColor;
    uniform float uAlpha;
    uniform vec3 uEmissive;
    uniform float uSpec;
    uniform float uShininess;
    uniform vec3 uCamPos;
    uniform vec3 uKeyDir;
    uniform vec3 uKeyCol;
    uniform vec3 uSkyCol;
    uniform vec3 uGroundCol;
    uniform vec3 uRimCol;
    uniform float uUseTex;
    uniform sampler2D uTex;
    void main() {
      vec3 N = normalize(vNrm);
      if (!gl_FrontFacing) N = -N;
      vec3 V = normalize(uCamPos - vWorld);
      vec3 L = normalize(uKeyDir);
      vec3 L2 = normalize(vec3(-0.75, 0.35, -0.55));
      vec4 base = vec4(uColor, uAlpha);
      if (uUseTex > 0.5) {
        vec4 t = texture2D(uTex, vUv);
        base.rgb *= t.rgb;
        base.a *= t.a;
      }
      float ndl = max(dot(N, L), 0.0);
      // gentle museum wrap lighting so shadows stay warm & soft
      float diff = (ndl * 0.72 + max(dot(N, L) * 0.5 + 0.5, 0.0) * 0.28);
      float fill = max(dot(N, L2), 0.0) * 0.28;
      float hemi = N.y * 0.5 + 0.5;
      vec3 amb = mix(uGroundCol, uSkyCol, hemi) * 0.58;
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), uShininess) * uSpec;
      float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8) * 0.24;
      vec3 col = base.rgb * (amb + uKeyCol * diff * 0.85 + vec3(0.86, 0.90, 0.98) * fill)
               + uKeyCol * spec
               + uRimCol * rim
               + uEmissive;
      gl_FragColor = vec4(col, base.a);
    }
  `;

  const PARTICLE_VS = `
    attribute vec3 aPos;
    attribute vec4 aCol;
    attribute float aSize;
    uniform mat4 uVP;
    uniform float uDpr;
    varying vec4 vCol;
    void main() {
      vCol = aCol;
      vec4 clip = uVP * vec4(aPos, 1.0);
      gl_Position = clip;
      gl_PointSize = clamp((aSize * uDpr * 260.0) / max(0.8, clip.w), 1.5, 56.0);
    }
  `;

  const PARTICLE_FS = `
    precision mediump float;
    varying vec4 vCol;
    void main() {
      vec2 d = gl_PointCoord - vec2(0.5);
      float r = length(d) * 2.0;
      if (r > 1.0) discard;
      float core = pow(1.0 - r, 2.2);
      float halo = (1.0 - r) * 0.45;
      gl_FragColor = vec4(vCol.rgb * (1.0 + core * 0.7), vCol.a * (core + halo));
    }
  `;

  function compileProgram(gl, vsSrc, fsSrc) {
    function sh(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('WebGL shader error:', gl.getShaderInfoLog(s));
      }
      return s;
    }
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    return p;
  }

  /* --------------------------- Scene Container --------------------------- */
  function createSceneHelpers(gl) {
    const meshes = [];
    const textures = [];

    function uploadGeo(g) {
      const pb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, pb);
      gl.bufferData(gl.ARRAY_BUFFER, g.pos, gl.STATIC_DRAW);
      const nb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, nb);
      gl.bufferData(gl.ARRAY_BUFFER, g.nrm, gl.STATIC_DRAW);
      const ub = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, ub);
      gl.bufferData(gl.ARRAY_BUFFER, g.uv, gl.STATIC_DRAW);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW);
      return { pb, nb, ub, ib, count: g.idx.length };
    }

    function add(geo, opts) {
      opts = opts || {};
      const gpu = geo._gpu || uploadGeo(geo);
      const node = {
        gpu,
        pos: opts.pos ? opts.pos.slice() : [0, 0, 0],
        rot: opts.rot ? opts.rot.slice() : [0, 0, 0],
        scl: opts.scl ? opts.scl.slice() : [1, 1, 1],
        color: typeof opts.color === 'string' ? hexRgb(opts.color) : (opts.color || [1, 1, 1]),
        alpha: opts.alpha != null ? opts.alpha : 1,
        emissive: typeof opts.emissive === 'string' ? hexRgb(opts.emissive) : (opts.emissive || [0, 0, 0]),
        spec: opts.spec != null ? opts.spec : 0.18,
        shininess: opts.shininess || 24,
        tex: opts.tex || null,
        cull: opts.cull !== false,
        parent: opts.parent || null,
        _world: M4.id()
      };
      meshes.push(node);
      return node;
    }

    function addGroup(opts) {
      opts = opts || {};
      return {
        pos: opts.pos ? opts.pos.slice() : [0, 0, 0],
        rot: opts.rot ? opts.rot.slice() : [0, 0, 0],
        scl: opts.scl ? opts.scl.slice() : [1, 1, 1],
        parent: opts.parent || null,
        _world: M4.id()
      };
    }

    function tex(w, h, fn, repeat) {
      const t = makeCanvasTex(gl, w, h, fn, repeat);
      textures.push(t);
      return t;
    }

    function updateWorlds(rootMat) {
      const seen = new Set();
      function resolve(n) {
        if (seen.has(n)) return n._world;
        seen.add(n);
        const local = M4.trs(n.pos, n.rot, n.scl);
        const pMat = n.parent ? resolve(n.parent) : rootMat;
        n._world = M4.mul(pMat, local);
        return n._world;
      }
      for (let i = 0; i < meshes.length; i++) resolve(meshes[i]);
    }

    function destroy() {
      const bufs = new Set();
      meshes.forEach(m => {
        bufs.add(m.gpu.pb); bufs.add(m.gpu.nb); bufs.add(m.gpu.ub); bufs.add(m.gpu.ib);
      });
      bufs.forEach(b => { try { gl.deleteBuffer(b); } catch (e) {} });
      textures.forEach(t => { try { gl.deleteTexture(t); } catch (e) {} });
      meshes.length = 0;
      textures.length = 0;
    }

    return { meshes, add, addGroup, tex, updateWorlds, destroy };
  }

  /* =========================================================================
     THE 12 BESPOKE 3D EXHIBITS
     ========================================================================= */

  /* 0: THE CAT — Ultra-cute stylized mochi-figurine 3D cream-ginger kitty */
  function buildCat(gl, S) {
    const headTex = S.tex(512, 512, (ctx, w, h) => {
      // Soft creamy honey-peach fur gradient
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#f0c78e');
      g.addColorStop(0.5, '#f8deb3');
      g.addColorStop(1, '#fcf1dc');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Gentle tabby stripes on back & top of head
      ctx.strokeStyle = 'rgba(204, 140, 74, 0.42)';
      ctx.lineCap = 'round';
      ctx.lineWidth = 11;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 115 + i * 44);
        ctx.quadraticCurveTo(w * 0.18, 102 + i * 44, w * 0.30, 122 + i * 44);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(w, 115 + i * 44);
        ctx.quadraticCurveTo(w * 0.82, 102 + i * 44, w * 0.70, 122 + i * 44);
        ctx.stroke();
      }

      // Front face centered at u = 0.5 (x = 256)
      const cx = w * 0.5, cy = h * 0.54;
      // Soft cute tabby forehead markings (3 delicate strokes)
      ctx.strokeStyle = '#cc8a4a';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(cx - 22, cy - 108); ctx.lineTo(cx - 14, cy - 72);
      ctx.moveTo(cx, cy - 114); ctx.lineTo(cx, cy - 68);
      ctx.moveTo(cx + 22, cy - 108); ctx.lineTo(cx + 14, cy - 72);
      ctx.stroke();
      // Soft rosy kawaii cheek blushes
      const blush = (bx, by) => {
        const bg = ctx.createRadialGradient(bx, by, 2, bx, by, 26);
        bg.addColorStop(0, 'rgba(244, 146, 138, 0.55)');
        bg.addColorStop(1, 'rgba(244, 146, 138, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(bx, by, 26, 0, Math.PI * 2); ctx.fill();
      };
      blush(cx - 64, cy + 28);
      blush(cx + 64, cy + 28);
      // Tiny sweet ":3" mouth drawn crisp on muzzle
      ctx.strokeStyle = '#5c4030';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy + 24);
      ctx.quadraticCurveTo(cx - 9, cy + 40, cx - 22, cy + 33);
      ctx.moveTo(cx, cy + 24);
      ctx.quadraticCurveTo(cx + 9, cy + 40, cx + 22, cy + 33);
      ctx.stroke();
    });

    const bodyTex = S.tex(256, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#f3ce98');
      g.addColorStop(0.55, '#f9e3be');
      g.addColorStop(1, '#fdf4e3');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Cute subtle ginger stripes strictly on the back (near u = 0 / 1)
      ctx.strokeStyle = 'rgba(202, 138, 72, 0.36)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 62 + i * 38); ctx.lineTo(w * 0.22, 68 + i * 38);
        ctx.moveTo(w, 62 + i * 38); ctx.lineTo(w * 0.78, 68 + i * 38);
        ctx.stroke();
      }
      // Clean soft cream oval tummy patch centered at u = 0.5 (front)
      ctx.fillStyle = '#fffbf2';
      ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.58, 66, 86, 0, 0, Math.PI * 2); ctx.fill();
    });

    const root = S.addGroup({ pos: [0, -0.10, 0] });

    // Cohesive smooth chibi teardrop mochi-loaf body (TOP -> BOTTOM for outward normals!)
    const bodyProf = [
      [0.34, 0.28],
      [0.44, 0.14],
      [0.57, -0.14],
      [0.66, -0.46],
      [0.64, -0.76],
      [0.44, -0.94],
      [0.01, -0.96]
    ];
    S.add(Geo.lathe(bodyProf, 36, { scaleZ: 0.94 }), {
      parent: root, rot: [0, Math.PI, 0], tex: bodyTex, spec: 0.10, shininess: 14
    });

    // Cute tiny rounded mochi paws tucked snugly in front
    [-0.22, 0.22].forEach(x => {
      S.add(Geo.sphere(0.155, 0.115, 0.175, 18, 14), {
        parent: root, pos: [x, -0.84, 0.48], color: '#fffbf2', spec: 0.12
      });
    });

    // Sleek crimson-coral ribbon collar + shiny gold jingle bell
    S.add(Geo.torus(0.42, 0.058, 28, 12), {
      parent: root, pos: [0, 0.20, 0.02], rot: [Math.PI * 0.5 + 0.06, 0, 0], color: '#cf4c42', spec: 0.28, shininess: 32
    });
    const bell = S.add(Geo.sphere(0.105, 0.105, 0.105, 18, 14), {
      parent: root, pos: [0, 0.12, 0.48], color: '#f2c45a', spec: 0.88, shininess: 72
    });

    // Big adorable marshmallow-round chibi head
    const headGrp = S.addGroup({ parent: root, pos: [0, 0.68, 0.05] });
    S.add(Geo.sphere(0.66, 0.55, 0.58, 32, 24), {
      parent: headGrp, rot: [0, Math.PI, 0], tex: headTex, spec: 0.12, shininess: 18
    });

    // Sculpted 3D glossy kawaii dark-espresso eyes + bright sparkle catchlight beads!
    [-0.25, 0.25].forEach(ex => {
      S.add(Geo.sphere(0.088, 0.098, 0.055, 16, 14), {
        parent: headGrp, pos: [ex, -0.02, 0.525], rot: [0, ex > 0 ? 0.26 : -0.26, 0],
        color: '#2c1f18', spec: 0.9, shininess: 90
      });
      S.add(Geo.sphere(0.030, 0.030, 0.022, 12, 10), {
        parent: headGrp, pos: [ex - 0.026, 0.024, 0.572], color: '#ffffff', emissive: '#999999', spec: 0.9
      });
      S.add(Geo.sphere(0.014, 0.014, 0.012, 10, 8), {
        parent: headGrp, pos: [ex + 0.028, -0.035, 0.570], color: '#ffffff', emissive: '#777777', spec: 0.9
      });
    });

    // Cute tiny sculpted pink button nose
    S.add(Geo.sphere(0.052, 0.036, 0.038, 14, 12), {
      parent: headGrp, pos: [0, -0.095, 0.572], color: '#ec928c', spec: 0.25
    });

    // Cute softly rounded triangular ears (TOP -> BOTTOM for outward normals!)
    const earProf = [
      [0.01, 0.23],
      [0.055, 0.20],
      [0.13, 0.10],
      [0.19, -0.04],
      [0.21, -0.18]
    ];
    const earGeo = Geo.lathe(earProf, 18, { scaleZ: 0.58 });
    const earInGeo = Geo.lathe([
      [0.008, 0.13],
      [0.04, 0.11],
      [0.10, 0.0],
      [0.13, -0.12]
    ], 16, { scaleZ: 0.40 });
    [-1, 1].forEach(s => {
      S.add(earGeo, {
        parent: headGrp, pos: [s * 0.40, 0.48, -0.02], rot: [0.10, 0, -s * 0.44],
        color: '#f0c78e', spec: 0.10
      });
      S.add(earInGeo, {
        parent: headGrp, pos: [s * 0.39, 0.46, 0.06], rot: [0.10, 0, -s * 0.44],
        color: '#f3b2ae', spec: 0.08
      });
    });

    // Delicate cute short whiskers
    const wGeo = Geo.cylinder(0.007, 0.006, 0.24, 6);
    [-1, 1].forEach(s => {
      [-0.10, 0.12].forEach((ang, wi) => {
        S.add(wGeo, {
          parent: headGrp, pos: [s * 0.62, -0.10 - wi * 0.065, 0.28],
          rot: [0, s * 0.32, Math.PI * 0.5 + s * ang], color: '#8a684b', spec: 0.05
        });
      });
    });

    // Plump, soft curved kitty tail curling gracefully BEHIND and out to the right side!
    const tailGrp = S.addGroup({ parent: root, pos: [0.02, -0.78, -0.46] });
    const tailPts = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const ang = t * Math.PI * 0.92;
      tailPts.push([
        0.10 + Math.sin(ang) * 0.68 + t * 0.26,
        0.04 + t * 0.58 + Math.sin(t * Math.PI) * 0.08,
        -0.06 - Math.sin(t * Math.PI) * 0.34 - t * 0.14
      ]);
    }
    S.add(Geo.tube(tailPts, t => 0.12 * (1 - t * 0.14), 14), {
      parent: tailGrp, color: '#f0c78e', spec: 0.10
    });
    // Rounded cream tail tip cap
    const lastPt = tailPts[tailPts.length - 1];
    S.add(Geo.sphere(0.105, 0.105, 0.105, 14, 12), {
      parent: tailGrp, pos: lastPt, color: '#fcf1dc', spec: 0.10
    });

    return {
      isScene: false,
      camDist: 4.35,
      camY: 0.28,
      targetY: 0.04,
      bg: [0, 0, 0, 0],
      update(t) {
        headGrp.rot[2] = Math.sin(t * 1.25) * 0.065;
        headGrp.rot[0] = Math.sin(t * 0.85) * 0.03;
        tailGrp.rot[1] = Math.sin(t * 2.2) * 0.18;
        bell.rot[2] = Math.sin(t * 2.2) * 0.12;
      }
    };
  }

  /* 1: THE SENIOR 3 NOTEBOOK — Thick 3D hardcover journal with "未来可期" & clasp */
  function buildNotebook(gl, S) {
    const coverTex = S.tex(512, 512, (ctx, w, h) => {
      // Soft sage-slate leather/linen bookcloth
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#859296');
      g.addColorStop(0.5, '#728085');
      g.addColorStop(1, '#5e6b70');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Fine woven linen grain
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      for (let i = 0; i < w; i += 6) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      }
      for (let j = 0; j < h; j += 6) {
        ctx.beginPath(); ctx.moveTo(0, j); ctx.lineTo(w, j); ctx.stroke();
      }
      // Subtle embossed border frame
      ctx.strokeStyle = 'rgba(242, 224, 180, 0.65)';
      ctx.lineWidth = 4;
      ctx.strokeRect(32, 28, w - 64, h - 56);
      ctx.strokeStyle = 'rgba(242, 224, 180, 0.34)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(44, 40, w - 88, h - 80);
      // Embossed gold "未来可期"
      ctx.fillStyle = '#f8e6bd';
      ctx.font = '600 68px "Songti SC", "STSong", "Noto Serif SC", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('未来可期', w * 0.5, h * 0.38);
      // Small delicate line & silver nameplate detail
      ctx.strokeStyle = 'rgba(248, 230, 189, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(w * 0.32, h * 0.48); ctx.lineTo(w * 0.68, h * 0.48); ctx.stroke();
      ctx.fillStyle = 'rgba(225, 232, 236, 0.85)';
      ctx.fillRect(w * 0.32, h * 0.78, w * 0.36, 36);
      ctx.fillStyle = '#475258';
      ctx.font = 'italic 20px Georgia, serif';
      ctx.fillText('Senior 3 · 2026', w * 0.5, h * 0.78 + 19);
    });

    const pagesTex = S.tex(256, 512, (ctx, w, h) => {
      ctx.fillStyle = '#f6eedc';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 5) {
        ctx.fillStyle = x % 10 === 0 ? 'rgba(130, 108, 82, 0.22)' : 'rgba(130, 108, 82, 0.09)';
        ctx.fillRect(x, 0, 2, h);
      }
    });

    const root = S.addGroup({ pos: [0, 0.04, 0], rot: [0.06, -0.22, -0.05] });
    // Front cover board
    S.add(Geo.box(1.52, 2.04, 0.08), {
      parent: root, pos: [0.04, 0, 0.24], tex: coverTex, spec: 0.16, shininess: 18
    });
    // Back cover board
    S.add(Geo.box(1.52, 2.04, 0.08), {
      parent: root, pos: [0.04, 0, -0.24], color: '#616d72', spec: 0.14, shininess: 16
    });
    // Rounded spine cylinder
    S.add(Geo.cylinder(0.28, 0.28, 2.05, 22), {
      parent: root, pos: [-0.70, 0, 0], scl: [0.68, 1, 1], color: '#546066', spec: 0.18, shininess: 22
    });
    // Spine raised bookbinding bands
    [-0.65, -0.22, 0.22, 0.65].forEach(y => {
      S.add(Geo.cylinder(0.295, 0.295, 0.055, 20), {
        parent: root, pos: [-0.71, y, 0], scl: [0.68, 1, 1], color: '#475257', spec: 0.22
      });
    });
    // Thick stacked cream paper block inside
    S.add(Geo.box(1.42, 1.94, 0.42), {
      parent: root, pos: [0.03, 0, 0], tex: pagesTex, spec: 0.06, shininess: 10
    });
    // Brass corner protectors on front cover
    [[0.76, 0.98], [0.76, -0.98]].forEach(p => {
      S.add(Geo.box(0.14, 0.14, 0.11), {
        parent: root, pos: [p[0], p[1], 0.24], color: '#cfa052', spec: 0.85, shininess: 64
      });
    });
    // Magnetic wrap-around strap clasp on right side
    S.add(Geo.box(0.32, 0.28, 0.06), {
      parent: root, pos: [0.66, -0.04, 0.30], color: '#d8c5a0', spec: 0.2
    });
    S.add(Geo.box(0.08, 0.28, 0.56), {
      parent: root, pos: [0.80, -0.04, 0.02], color: '#cdb892', spec: 0.2
    });
    S.add(Geo.cylinder(0.065, 0.065, 0.05, 18), {
      parent: root, pos: [0.58, -0.04, 0.33], rot: [Math.PI * 0.5, 0, 0], color: '#d8ab58', spec: 0.9, shininess: 72
    });
    // Hanging terracotta silk bookmark ribbon (gently sways)
    const ribbon = S.add(Geo.box(0.11, 0.55, 0.018), {
      parent: root, pos: [-0.28, -1.16, 0.02], rot: [0.12, 0.1, 0.08], color: '#b44d38', spec: 0.24
    });

    return {
      isScene: false,
      camDist: 4.5,
      camY: 0.32,
      targetY: 0.0,
      bg: [0, 0, 0, 0],
      update(t) {
        ribbon.rot[2] = 0.08 + Math.sin(t * 1.8) * 0.08;
        ribbon.rot[0] = 0.12 + Math.cos(t * 1.4) * 0.05;
      }
    };
  }

  /* 2: THE GREAT WALL — Live 3D Mountain Ridge Diorama with Sweeping Camera Movement */
  function buildGreatWall(gl, S) {
    const hillTex = S.tex(512, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#729260');
      g.addColorStop(0.5, '#8ca872');
      g.addColorStop(1, '#668255');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(92, 122, 68, 0.22)' : 'rgba(176, 194, 132, 0.18)';
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, 8 + Math.random() * 26, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    function ridgeY(x, z) {
      const spine = Math.sin(x * 0.62) * 0.55;
      const dist = Math.abs(z - spine);
      const crest = 0.55 + Math.sin(x * 0.45 + 0.8) * 0.38 + Math.cos(x * 0.9) * 0.18;
      const falloff = Math.exp(-dist * dist * 0.45);
      const foothills = Math.sin(x * 1.1 + z * 0.9) * 0.16;
      return -1.15 + (crest + 1.05) * falloff + foothills * 0.45;
    }

    // Lush rolling 3D green mountain ridge
    S.add(Geo.terrain(7.4, 5.6, 48, 38, ridgeY), {
      tex: hillTex, spec: 0.05, shininess: 8
    });

    // Winding stone Great Wall rampart segments along the ridge
    const wallStone = '#d5c7ab';
    const battlementStone = '#e5dac2';
    const segs = 28;
    const wallPts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = -2.75 + t * 5.5;
      const z = Math.sin(x * 0.62) * 0.55;
      const y = ridgeY(x, z);
      wallPts.push([x, y, z]);
    }
    for (let i = 0; i < segs; i++) {
      const a = wallPts[i], b = wallPts[i + 1];
      const mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5, mz = (a[2] + b[2]) * 0.5;
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
      const len = Math.hypot(dx, dy, dz);
      const yaw = Math.atan2(-dz, dx);
      const pitch = Math.atan2(dy, Math.hypot(dx, dz));
      // main wall body
      S.add(Geo.box(len + 0.06, 0.34, 0.22), {
        pos: [mx, my + 0.12, mz], rot: [0, yaw, pitch], color: wallStone, spec: 0.08
      });
      // crenelations (merlons)
      if (i % 2 === 0) {
        S.add(Geo.box(0.09, 0.10, 0.05), {
          pos: [mx, my + 0.32, mz + 0.09], rot: [0, yaw, pitch], color: battlementStone, spec: 0.08
        });
        S.add(Geo.box(0.09, 0.10, 0.05), {
          pos: [mx, my + 0.32, mz - 0.09], rot: [0, yaw, pitch], color: battlementStone, spec: 0.08
        });
      }
    }

    // 3 iconic stone watchtowers along the wall
    [4, 14, 24].forEach((idx, ti) => {
      const p = wallPts[idx];
      const tw = S.addGroup({ pos: [p[0], p[1] + 0.22, p[2]] });
      S.add(Geo.box(0.42, 0.52, 0.42), { parent: tw, color: '#ccbd9f', spec: 0.08 });
      // Tower roof pavilion
      S.add(Geo.cylinder(0.05, 0.36, 0.22, 4), {
        parent: tw, pos: [0, 0.36, 0], rot: [0, Math.PI * 0.25, 0], color: '#6b655c', spec: 0.14
      });
      // Warm arched doorway window glow
      S.add(Geo.box(0.11, 0.15, 0.44), {
        parent: tw, pos: [0, 0.04, 0], color: '#4c3e32', emissive: ti === 1 ? '#5c3c18' : '#2a2119'
      });
    });

    // Little watercolor pine trees scattered on slopes
    const treeCone = Geo.cylinder(0.01, 0.16, 0.34, 8);
    const treePositions = [
      [-2.1, 1.05], [-1.6, 0.85], [-1.3, -0.9], [-0.6, 1.2], [-0.2, -0.8],
      [0.4, 1.15], [0.9, -0.75], [1.4, 0.95], [1.8, -0.95], [2.2, 0.78],
      [-2.4, -0.55], [0.1, 1.45], [-0.9, -1.2], [1.2, 1.35], [2.4, -0.45]
    ];
    treePositions.forEach((tp, i) => {
      const y = ridgeY(tp[0], tp[1]);
      const sc = 0.75 + (i % 4) * 0.18;
      S.add(treeCone, {
        pos: [tp[0], y + 0.16 * sc, tp[1]], scl: [sc, sc, sc],
        color: i % 2 ? '#4d6f49' : '#5e8253', spec: 0.04
      });
    });

    // Warm golden sunrise sun + soft drifting clouds
    S.add(Geo.sphere(0.42, 0.42, 0.42, 20, 16), {
      pos: [1.6, 2.0, -3.4], color: '#ffddb0', emissive: '#e6a564', spec: 0
    });
    const clouds = [];
    [[-1.8, 1.55, -2.0, 1.0], [0.4, 1.8, -2.5, 0.85], [2.2, 1.35, -1.6, 0.9]].forEach(cp => {
      const cg = S.addGroup({ pos: [cp[0], cp[1], cp[2]], scl: [cp[3], cp[3], cp[3]] });
      S.add(Geo.sphere(0.45, 0.20, 0.26, 14, 10), { parent: cg, color: '#fff8ec', emissive: '#282218', spec: 0 });
      S.add(Geo.sphere(0.32, 0.18, 0.22, 12, 10), { parent: cg, pos: [0.30, -0.04, 0.04], color: '#fff8ec', emissive: '#282218', spec: 0 });
      S.add(Geo.sphere(0.28, 0.16, 0.22, 12, 10), { parent: cg, pos: [-0.30, -0.05, 0.02], color: '#fff8ec', emissive: '#282218', spec: 0 });
      clouds.push({ g: cg, baseX: cp[0] });
    });

    return {
      isScene: true,
      camDist: 4.9,
      camY: 1.55,
      targetY: 0.18,
      bg: [0.92, 0.90, 0.84, 1.0],
      keyDir: [0.65, 0.8, 0.4],
      cameraPath(t) {
        // Smooth cinematic sweeping camera along the Great Wall ridge!
        const sweep = Math.sin(t * 0.26);
        const angle = sweep * 0.68;
        const r = 4.65 - Math.cos(t * 0.26) * 0.55;
        return {
          eye: [Math.sin(angle) * r, 1.45 + Math.sin(t * 0.34) * 0.32, Math.cos(angle) * r],
          target: [sweep * 0.95, 0.22 + Math.sin(t * 0.2) * 0.08, 0.05]
        };
      },
      update(t) {
        clouds.forEach((c, i) => {
          c.g.pos[0] = ((c.baseX + t * (0.12 + i * 0.03) + 4.5) % 9.0) - 4.5;
        });
      }
    };
  }

  /* 3: THE DRESS — 3D Ankle-Length Dark Navy & White Striped Dress with 3 Upper Buttons */
  function buildDress(gl, S) {
    // High-contrast crisp dark navy blue & pure white horizontal stripes texture
    const stripeTex = S.tex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#fcfbf7';
      ctx.fillRect(0, 0, w, h);
      const bands = 16;
      const step = h / bands;
      for (let i = 0; i < bands; i++) {
        ctx.fillStyle = '#193056';
        ctx.fillRect(0, i * step + step * 0.24, w, step * 0.48);
        // subtle woven cotton texture highlight
        ctx.fillStyle = 'rgba(14, 28, 52, 0.25)';
        ctx.fillRect(0, i * step + step * 0.56, w, step * 0.14);
      }
    }, true);

    const bodiceTex = S.tex(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#fcfbf7';
      ctx.fillRect(0, 0, w, h);
      const bands = 7;
      const step = h / bands;
      for (let i = 0; i < bands; i++) {
        ctx.fillStyle = '#193056';
        ctx.fillRect(0, i * step + step * 0.25, w, step * 0.46);
      }
      // Crisp white upper front button placket centered at u = 0.5 (z+ after PI rotation)
      ctx.fillStyle = '#fdfbf6';
      ctx.fillRect(w * 0.47, 0, w * 0.06, h * 0.68);
      ctx.strokeStyle = 'rgba(42, 56, 78, 0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.47, 0, w * 0.06, h * 0.68);
    });

    const root = S.addGroup({ pos: [0, -0.02, 0] });

    // Long flowing ANKLE-LENGTH pleated skirt (tall, graceful maxi-to-ankle silhouette!)
    const skirtProfile = [
      [0.34, 0.26, 0.05],
      [0.42, 0.02, 0.25],
      [0.52, -0.28, 0.48],
      [0.62, -0.60, 0.72],
      [0.72, -0.94, 0.90],
      [0.80, -1.24, 1.00],
      [0.76, -1.26, 0.96]
    ];
    S.add(Geo.lathe(skirtProfile, 48, { scaleZ: 0.74, pleats: 10, pleatAmp: 0.048 }), {
      parent: root, tex: stripeTex, spec: 0.09, shininess: 14, cull: false
    });

    // Fitted striped bodice (upper torso)
    const bodiceProfile = [
      [0.24, 1.04, 0],
      [0.38, 0.94, 0],
      [0.41, 0.76, 0],
      [0.37, 0.52, 0],
      [0.33, 0.26, 0]
    ];
    S.add(Geo.lathe(bodiceProfile, 36, { scaleZ: 0.66 }), {
      parent: root, rot: [0, Math.PI, 0], tex: bodiceTex, spec: 0.1, shininess: 14, cull: false
    });

    // Crisp white Peter Pan collar resting around neckline
    const collarL = S.add(Geo.sphere(0.18, 0.055, 0.14, 16, 10), {
      parent: root, pos: [-0.14, 0.98, 0.13], rot: [0.35, 0.22, -0.24], color: '#fdfaf3', spec: 0.12
    });
    const collarR = S.add(Geo.sphere(0.18, 0.055, 0.14, 16, 10), {
      parent: root, pos: [0.14, 0.98, 0.13], rot: [0.35, -0.22, 0.24], color: '#fdfaf3', spec: 0.12
    });
    // Back collar trim
    S.add(Geo.torus(0.22, 0.04, 24, 10), {
      parent: root, pos: [0, 1.01, -0.02], rot: [Math.PI * 0.5, 0, 0], scl: [1, 0.74, 0.75], color: '#fdfaf3', spec: 0.1
    });

    // Cute puff short sleeves (dark navy & white striped) + white cuffs
    [-1, 1].forEach(s => {
      S.add(Geo.sphere(0.22, 0.20, 0.18, 18, 14), {
        parent: root, pos: [s * 0.48, 0.84, 0.0], rot: [0, 0, -s * 0.34], tex: stripeTex, spec: 0.09
      });
      S.add(Geo.torus(0.145, 0.028, 18, 10), {
        parent: root, pos: [s * 0.54, 0.69, 0.0], rot: [Math.PI * 0.5, -s * 0.38, 0], color: '#fcfaf4', spec: 0.12
      });
    });

    // EXACTLY 3 Upper Pearl 3D Buttons on top chest placket!
    const btnGeo = Geo.sphere(0.036, 0.036, 0.022, 14, 10);
    [0.86, 0.74, 0.62].forEach((by, bi) => {
      const bz = bi === 0 ? 0.268 : (bi === 1 ? 0.278 : 0.266);
      S.add(btnGeo, {
        parent: root, pos: [0, by, bz], color: '#fffef8', spec: 0.75, shininess: 56
      });
    });

    // Dark navy waist sash wrapped 360° + cute 3D bow & hanging ribbon tails
    S.add(Geo.torus(0.35, 0.045, 32, 10), {
      parent: root, pos: [0, 0.27, 0], rot: [Math.PI * 0.5, 0, 0], scl: [1, 0.72, 1.15], color: '#182e52', spec: 0.16
    });
    // Bow knot + twin loops
    S.add(Geo.sphere(0.06, 0.055, 0.05, 14, 10), {
      parent: root, pos: [0, 0.27, 0.28], color: '#16294a', spec: 0.18
    });
    [-1, 1].forEach(s => {
      S.add(Geo.sphere(0.12, 0.065, 0.042, 14, 10), {
        parent: root, pos: [s * 0.11, 0.28, 0.28], rot: [0.1, -s * 0.25, s * 0.18], color: '#1d365f', spec: 0.18
      });
      // Hanging ribbon tail
      S.add(Geo.box(0.055, 0.42, 0.018), {
        parent: root, pos: [s * 0.08, 0.04, 0.32], rot: [-0.14, 0, s * 0.16], color: '#182e52', spec: 0.16
      });
    });

    return {
      isScene: false,
      camDist: 4.8,
      camY: 0.15,
      targetY: -0.1,
      bg: [0, 0, 0, 0],
      update(t) {
        // Soft breeze sway
        root.rot[2] = Math.sin(t * 1.25) * 0.032;
        collarL.rot[0] = 0.35 + Math.sin(t * 1.25) * 0.02;
        collarR.rot[0] = 0.35 + Math.sin(t * 1.25) * 0.02;
      }
    };
  }

  /* 4: LANGQIAO — Live 3D Sichuan Covered Bridge Diorama + Riverside Camera Movement */
  function buildLangqiao(gl, S) {
    const waterTex = S.tex(512, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#4f8582');
      g.addColorStop(0.5, '#639b95');
      g.addColorStop(1, '#447878');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(235, 248, 244, 0.22)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 65; i++) {
        const x = Math.random() * w, y = Math.random() * h;
        ctx.beginPath();
        ctx.moveTo(x - 28, y);
        ctx.quadraticCurveTo(x, y + 6, x + 28, y);
        ctx.stroke();
      }
    }, true);

    // Emerald river water plane
    const water = S.add(Geo.box(7.8, 0.06, 6.2), {
      pos: [0, -0.78, 0], tex: waterTex, spec: 0.65, shininess: 48
    });

    // Mossy stone-and-grass riverbanks on left & right
    [-2.55, 2.55].forEach(x => {
      S.add(Geo.sphere(1.65, 0.82, 2.6, 20, 14), {
        pos: [x, -0.74, -0.1], color: '#6b8b5b', spec: 0.06
      });
      // Stone abutment pier
      S.add(Geo.box(0.85, 0.85, 1.05), {
        pos: [x > 0 ? 1.48 : -1.48, -0.45, 0], color: '#b8ae99', spec: 0.08
      });
    });

    // Curved stone bridge arch spanning the river
    S.add(Geo.torus(1.26, 0.16, 26, 12, Math.PI), {
      pos: [0, -0.78, 0], scl: [1.06, 0.72, 2.9], color: '#c4ba9f', spec: 0.1
    });

    // Timber bridge deck & stone side walls
    S.add(Geo.box(3.3, 0.16, 1.02), {
      pos: [0, 0.12, 0], color: '#8f6b47', spec: 0.12
    });
    // Carved wooden balustrades (front & back)
    [-0.44, 0.44].forEach(z => {
      S.add(Geo.box(3.1, 0.06, 0.06), { pos: [0, 0.42, z], color: '#8c4132', spec: 0.15 });
      for (let x = -1.35; x <= 1.36; x += 0.34) {
        S.add(Geo.box(0.055, 0.28, 0.055), { pos: [x, 0.28, z], color: '#7d392b', spec: 0.12 });
      }
    });

    // Classic crimson Sichuan timber pillars supporting the covered pavilion roof
    [-1.2, -0.42, 0.42, 1.2].forEach(x => {
      [-0.40, 0.40].forEach(z => {
        S.add(Geo.cylinder(0.055, 0.06, 0.86, 12), {
          pos: [x, 0.58, z], color: '#8f3829', spec: 0.18
        });
      });
    });

    // Sweeping dark-tiled covered bridge roof (two-tier traditional Langqiao eaves!)
    // Main pitched eaves
    S.add(Geo.box(3.55, 0.10, 0.82), {
      pos: [0, 1.12, 0.30], rot: [0.46, 0, 0], color: '#454a4f', spec: 0.24, shininess: 28
    });
    S.add(Geo.box(3.55, 0.10, 0.82), {
      pos: [0, 1.12, -0.30], rot: [-0.46, 0, 0], color: '#454a4f', spec: 0.24, shininess: 28
    });
    // Upper central pavilion tier
    S.add(Geo.box(1.55, 0.24, 0.84), {
      pos: [0, 1.34, 0], color: '#9c4332', spec: 0.14
    });
    S.add(Geo.box(1.92, 0.09, 0.66), {
      pos: [0, 1.56, 0.24], rot: [0.44, 0, 0], color: '#3b4046', spec: 0.26, shininess: 32
    });
    S.add(Geo.box(1.92, 0.09, 0.66), {
      pos: [0, 1.56, -0.24], rot: [-0.44, 0, 0], color: '#3b4046', spec: 0.26, shininess: 32
    });
    // Ornamental ridge & golden finial
    S.add(Geo.box(1.86, 0.06, 0.08), { pos: [0, 1.72, 0], color: '#c8a66b', spec: 0.6 });
    S.add(Geo.sphere(0.08, 0.12, 0.08, 12, 10), { pos: [0, 1.82, 0], color: '#d9ae5a', spec: 0.8 });

    // Glowing warm red lanterns swaying gently under the bridge eaves
    const lanterns = [];
    [-0.95, 0, 0.95].forEach((x, i) => {
      const lg = S.addGroup({ pos: [x, 0.96, 0.44] });
      S.add(Geo.sphere(0.085, 0.105, 0.085, 14, 10), {
        parent: lg, pos: [0, -0.14, 0], color: '#e65b3d', emissive: '#a83c18', spec: 0.2
      });
      lanterns.push({ g: lg, ph: i * 1.4 });
    });

    // Weeping willow tree on left riverbank + misty distant green hills
    S.add(Geo.cylinder(0.08, 0.14, 1.45, 10), { pos: [-2.25, 0.25, -0.55], rot: [0, 0, -0.22], color: '#6b5039' });
    [[-2.0, 1.05, -0.5], [-2.35, 1.15, -0.35], [-1.85, 0.92, -0.25]].forEach(p => {
      S.add(Geo.sphere(0.42, 0.34, 0.42, 14, 10), { pos: p, color: '#7a9e66', spec: 0.05 });
    });
    // Distant misty mountains
    S.add(Geo.sphere(2.8, 1.4, 1.2, 18, 12), { pos: [-1.4, -0.15, -3.5], color: '#9cb3a4', spec: 0.02 });
    S.add(Geo.sphere(3.0, 1.65, 1.2, 18, 12), { pos: [1.7, -0.05, -3.8], color: '#8ea89c', spec: 0.02 });

    return {
      isScene: true,
      camDist: 4.7,
      camY: 0.9,
      targetY: 0.22,
      bg: [0.89, 0.92, 0.89, 1.0],
      keyDir: [0.55, 0.85, 0.5],
      cameraPath(t) {
        // Gentle riverside camera glide curving around the Sichuan covered bridge
        const drift = Math.sin(t * 0.28);
        const angle = drift * 0.62;
        const r = 4.35 + Math.cos(t * 0.28) * 0.42;
        return {
          eye: [Math.sin(angle) * r, 0.72 + Math.sin(t * 0.38) * 0.24, Math.cos(angle) * r],
          target: [drift * 0.35, 0.24, 0]
        };
      },
      update(t) {
        water.pos[1] = -0.78 + Math.sin(t * 1.9) * 0.015;
        lanterns.forEach(l => {
          l.g.rot[2] = Math.sin(t * 2.1 + l.ph) * 0.12;
        });
      }
    };
  }

  /* 5: THE SUNFLOWER — 3D Sculpted Sunflower + Tiny Hanging Spider */
  function buildSunflower(gl, S) {
    const seedTex = S.tex(256, 256, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w * 0.48);
      g.addColorStop(0, '#5a3a1e');
      g.addColorStop(0.65, '#422814');
      g.addColorStop(1, '#2f1c0e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Fibonacci spiral seeds
      for (let i = 0; i < 160; i++) {
        const r = Math.sqrt(i / 160) * w * 0.44;
        const a = i * 2.39996;
        ctx.fillStyle = i % 3 === 0 ? '#784e28' : '#3a2210';
        ctx.beginPath();
        ctx.arc(w * 0.5 + Math.cos(a) * r, h * 0.5 + Math.sin(a) * r, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    const root = S.addGroup({ pos: [0, -0.05, 0] });
    // Graceful curved green stem
    const stemPts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      stemPts.push([Math.sin(t * Math.PI) * 0.14, -1.25 + t * 1.95, Math.sin(t * Math.PI) * 0.08]);
    }
    S.add(Geo.tube(stemPts, t => 0.055 - t * 0.012, 12), {
      parent: root, color: '#587d44', spec: 0.12
    });

    // Two sculpted botanical leaves
    const leafGeo = Geo.leaf(0.76, 0.42, 0.12);
    S.add(leafGeo, {
      parent: root, pos: [0.08, -0.45, 0.04], rot: [0.3, 0.2, 1.15], color: '#658c4c', spec: 0.12, cull: false
    });
    S.add(leafGeo, {
      parent: root, pos: [0.12, -0.18, 0.05], rot: [0.15, -0.2, -1.12], color: '#6e9652', spec: 0.12, cull: false
    });

    // Flower head group
    const flower = S.addGroup({ parent: root, pos: [0.02, 0.72, 0.06], rot: [-0.14, 0, 0.04] });
    // Green calyx cup on back of sunflower
    S.add(Geo.sphere(0.36, 0.36, 0.18, 20, 12), {
      parent: flower, pos: [0, 0, -0.08], color: '#50753c', spec: 0.1
    });
    // Dark textured spiral seed center disk
    S.add(Geo.sphere(0.37, 0.37, 0.15, 24, 16), {
      parent: flower, pos: [0, 0, 0.04], tex: seedTex, spec: 0.12, shininess: 14
    });

    // Two full concentric rings of 3D golden-yellow petals (32 petals total!)
    const petalGeo = Geo.leaf(0.56, 0.20, 0.06);
    for (let ring = 0; ring < 2; ring++) {
      const count = 16;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ring * (Math.PI / count);
        const pg = S.addGroup({ parent: flower, rot: [0, 0, a] });
        S.add(petalGeo, {
          parent: pg,
          pos: [0, 0.31, ring === 0 ? 0.04 : -0.01],
          rot: [ring === 0 ? -0.18 : 0.06, 0, 0],
          color: ring === 0 ? '#f4be36' : '#e6a324',
          spec: 0.16,
          cull: false
        });
      }
    }

    // THE CUTE TINY HANGING SPIDER on a silk thread from the right leaf!
    const silk = S.add(Geo.cylinder(0.004, 0.004, 0.62, 6), {
      parent: root, pos: [0.58, -0.45, 0.10], color: '#c4b8a6', spec: 0.4
    });
    const spider = S.addGroup({ parent: root, pos: [0.58, -0.78, 0.10] });
    // Plump abdomen + tiny head + glossy white-dot eyes + 8 cute curved legs
    S.add(Geo.sphere(0.11, 0.10, 0.12, 16, 12), { parent: spider, color: '#2b2421', spec: 0.42, shininess: 38 });
    S.add(Geo.sphere(0.075, 0.07, 0.08, 14, 10), { parent: spider, pos: [0, -0.02, 0.09], color: '#382f2b', spec: 0.35 });
    [-0.026, 0.026].forEach(ex => {
      S.add(Geo.sphere(0.018, 0.018, 0.015, 8, 8), {
        parent: spider, pos: [ex, 0.01, 0.155], color: '#ffffff', emissive: '#555555', spec: 0.9
      });
    });
    const legGeo = Geo.cylinder(0.008, 0.006, 0.19, 6);
    [-1, 1].forEach(s => {
      [-0.45, -0.15, 0.15, 0.45].forEach(la => {
        S.add(legGeo, {
          parent: spider, pos: [s * 0.13, -0.02, la * 0.12],
          rot: [la * 0.5, 0, s * 1.15], color: '#241e1b', spec: 0.2
        });
      });
    });

    return {
      isScene: false,
      camDist: 4.5,
      camY: 0.25,
      targetY: -0.02,
      bg: [0, 0, 0, 0],
      update(t) {
        root.rot[2] = Math.sin(t * 1.0) * 0.035;
        const bob = Math.sin(t * 2.2) * 0.09;
        spider.pos[1] = -0.78 + bob;
        spider.rot[1] = Math.sin(t * 1.5) * 0.45;
        silk.scl[1] = 1 - bob * 1.1;
        silk.pos[1] = -0.45 + bob * 0.5;
      }
    };
  }

  /* 6: EARS, PIERCED — Cute 3D Smiley Emoji Face with 2 Sculpted 3D Pierced Ears (no 360° spin!) */
  function buildEars(gl, S) {
    // Warm cheerful 3D clay-emoji face texture (rosy cheeks + cute smile)
    const emojiTex = S.tex(512, 512, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w * 0.46, h * 0.38, 30, w * 0.5, h * 0.5, w * 0.52);
      g.addColorStop(0, '#ffe378');
      g.addColorStop(0.55, '#ffd04d');
      g.addColorStop(1, '#f4b532');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Front face centered at u = 0.5 (x = 256)
      const cx = w * 0.5, cy = h * 0.52;
      // Warm rosy emoji cheek blushes
      const blush = (bx, by) => {
        const bg = ctx.createRadialGradient(bx, by, 4, bx, by, 38);
        bg.addColorStop(0, 'rgba(244, 118, 96, 0.56)');
        bg.addColorStop(1, 'rgba(244, 118, 96, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(bx, by, 38, 0, Math.PI * 2); ctx.fill();
      };
      blush(cx - 72, cy + 28);
      blush(cx + 72, cy + 28);

      // Happy confident smiling mouth curve
      ctx.strokeStyle = '#5c361a';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy + 16, 44, 0.22 * Math.PI, 0.78 * Math.PI);
      ctx.stroke();

      // Gentle happy eyebrows
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(cx - 46, cy - 34, 24, 1.15 * Math.PI, 1.85 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 46, cy - 34, 24, 1.15 * Math.PI, 1.85 * Math.PI);
      ctx.stroke();
    });

    const root = S.addGroup({ pos: [0, 0.04, 0] });

    // Big cheerful glossy 3D Emoji Head
    S.add(Geo.sphere(0.84, 0.82, 0.76, 36, 28), {
      parent: root, rot: [0, Math.PI, 0], tex: emojiTex, spec: 0.36, shininess: 36
    });
    // Sculpted 3D glossy dark eyes + sparkle highlight dots on the emoji
    [-0.29, 0.29].forEach(ex => {
      S.add(Geo.sphere(0.092, 0.115, 0.06, 18, 14), {
        parent: root, pos: [ex, 0.09, 0.725], rot: [0, ex > 0 ? 0.28 : -0.28, 0],
        color: '#3a2212', spec: 0.9, shininess: 92
      });
      S.add(Geo.sphere(0.032, 0.032, 0.022, 12, 10), {
        parent: root, pos: [ex - 0.028, 0.14, 0.778], color: '#ffffff', emissive: '#999999', spec: 0.9
      });
    });

    // TWO REALISTIC-CUTE SCULPTED 3D HUMAN EARS beside the big emoji face!
    const earOuter = '#f2c3a4';
    const earRim = '#f7d2b8';
    const earShadow = '#d69978';
    const goldCol = '#f2c14e';

    function buildAnatomicalEar(side) {
      const eg = S.addGroup({
        parent: root,
        pos: [side * 0.94, 0.0, -0.02],
        rot: [0, -side * 0.22, -side * 0.06]
      });

      // Upper rounded pinna (slightly wider at top, tapering naturally toward lobe)
      S.add(Geo.sphere(0.24, 0.36, 0.12, 22, 16), {
        parent: eg, pos: [side * 0.02, 0.07, -0.02], color: earOuter, spec: 0.18, shininess: 20
      });
      // Natural curved C-shaped outer helix rim wrapping top -> outer side -> lobe!
      const helixPts = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        // curves from inner-top (-0.10, 0.34) over crown (0.14, 0.42) down outer edge (0.24, 0.06) to lobe (0.04, -0.34)
        const ang = (0.85 - t * 1.45) * Math.PI;
        const rx = 0.23 * (1 - t * 0.18);
        const ry = 0.39;
        helixPts.push([
          side * (0.02 + Math.cos(ang) * rx),
          0.04 + Math.sin(ang) * ry,
          0.035 + Math.sin(t * Math.PI) * 0.03
        ]);
      }
      S.add(Geo.tube(helixPts, t => 0.056 - t * 0.012, 12), {
        parent: eg, color: earRim, spec: 0.22, shininess: 24
      });

      // Inner antihelix curve (gives unmistakable ear anatomy!)
      const antiPts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const ang = (0.52 - t * 1.05) * Math.PI;
        antiPts.push([
          side * (-0.01 + Math.cos(ang) * 0.13),
          0.03 + Math.sin(ang) * 0.23,
          0.065
        ]);
      }
      S.add(Geo.tube(antiPts, 0.036, 10), {
        parent: eg, color: earOuter, spec: 0.18
      });

      // Cupped inner concha hollow (warm ear depth shadow)
      S.add(Geo.sphere(0.11, 0.16, 0.065, 16, 12), {
        parent: eg, pos: [-side * 0.06, -0.04, 0.068], color: earShadow, spec: 0.08
      });
      // Little tragus flap facing the cheek
      S.add(Geo.sphere(0.055, 0.078, 0.055, 12, 10), {
        parent: eg, pos: [-side * 0.14, -0.09, 0.085], color: earRim, spec: 0.16
      });
      // Soft plump rounded earlobe
      S.add(Geo.sphere(0.145, 0.155, 0.105, 18, 14), {
        parent: eg, pos: [side * 0.0, -0.31, 0.02], color: earOuter, spec: 0.18
      });

      if (side === -1) {
        // LEFT EAR: sparkling gold FLAT piercing (upper flat cartilage) + gold STUD (earlobe)
        S.add(Geo.sphere(0.056, 0.056, 0.036, 16, 12), {
          parent: eg, pos: [-0.05, 0.22, 0.125], color: goldCol, emissive: '#543808', spec: 0.98, shininess: 96
        });
        S.add(Geo.sphere(0.054, 0.054, 0.036, 16, 12), {
          parent: eg, pos: [-0.01, -0.33, 0.12], color: goldCol, emissive: '#543808', spec: 0.98, shininess: 96
        });
      } else {
        // RIGHT EAR: delicate gold HOOP + second gold STUD on earlobe!
        S.add(Geo.torus(0.092, 0.022, 24, 10), {
          parent: eg, pos: [-0.02, -0.40, 0.04], rot: [0, 0.62, 0],
          color: goldCol, emissive: '#4c3206', spec: 0.98, shininess: 96
        });
        S.add(Geo.sphere(0.050, 0.050, 0.034, 16, 12), {
          parent: eg, pos: [0.09, -0.29, 0.118], color: goldCol, emissive: '#543808', spec: 0.98, shininess: 96
        });
      }
      return eg;
    }

    buildAnatomicalEar(-1);
    buildAnatomicalEar(1);

    const sparkles = [
      { pos: [-1.10, 0.34, 0.22], ph: 0 },
      { pos: [-1.02, -0.36, 0.22], ph: 1.7 },
      { pos: [1.08, -0.38, 0.24], ph: 3.0 },
      { pos: [1.14, -0.18, 0.22], ph: 4.4 }
    ];

    return {
      isScene: false,
      noSpin: true,
      camDist: 4.15,
      camY: 0.10,
      targetY: 0.02,
      bg: [0, 0, 0, 0],
      update(t) {
        // Friendly subtle nod & cheerful sway (never flips around!)
        root.pos[1] = 0.04 + Math.sin(t * 1.8) * 0.045;
        root.rot[2] = Math.sin(t * 1.15) * 0.05;
        root.rot[1] = Math.sin(t * 0.85) * 0.14;
      },
      particles(t, push) {
        sparkles.forEach(sp => {
          const glow = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(t * 2.8 + sp.ph)), 3);
          push(sp.pos[0], sp.pos[1] + Math.sin(t * 1.5 + sp.ph) * 0.03, sp.pos[2], 1.0, 0.94, 0.62, glow, 0.26 * glow);
        });
      }
    };
  }

  /* 7: THE RED FIVE-STAR — Sculpted 3D Beveled Crimson Star with warm floating sparkles */
  function buildStar(gl, S) {
    const root = S.addGroup({ pos: [0, 0.04, 0] });
    // Sculpted 3D faceted crimson star
    S.add(Geo.star3D(5, 1.18, 0.48, 0.36), {
      parent: root, color: '#bd3d30', emissive: '#1e0604', spec: 0.55, shininess: 48
    });
    // Subtle inner golden-brass center pip
    S.add(Geo.sphere(0.11, 0.11, 0.08, 16, 12), {
      parent: root, pos: [0, 0, 0.34], color: '#e5b864', spec: 0.85, shininess: 72
    });
    S.add(Geo.sphere(0.11, 0.11, 0.08, 16, 12), {
      parent: root, pos: [0, 0, -0.34], color: '#e5b864', spec: 0.85, shininess: 72
    });

    const motes = [];
    for (let i = 0; i < 16; i++) {
      motes.push({ a: (i / 16) * Math.PI * 2, r: 1.25 + (i % 3) * 0.22, y: ((i % 5) - 2) * 0.32, sp: 0.4 + (i % 4) * 0.18 });
    }

    return {
      isScene: false,
      camDist: 4.2,
      camY: 0.18,
      targetY: 0.02,
      bg: [0, 0, 0, 0],
      update(t) {
        root.pos[1] = 0.04 + Math.sin(t * 1.6) * 0.07;
        root.rot[2] = Math.sin(t * 0.9) * 0.06;
      },
      particles(t, push) {
        motes.forEach((m, i) => {
          const ang = m.a + t * m.sp;
          const a = 0.35 + 0.55 * Math.sin(t * 2.4 + i);
          push(Math.cos(ang) * m.r, m.y + Math.sin(t + i) * 0.08, Math.sin(ang) * m.r * 0.55,
            1.0, 0.86, 0.52, Math.max(0.1, a), 0.18);
        });
      }
    };
  }

  /* 8: THE STUDENT OCTOPUS — Authentic Hong Kong Personalised Student Octopus 3D Card */
  function buildOctopus(gl, S) {
    const frontTex = S.tex(512, 512, (ctx, w, h) => {
      // Authentic cool metallic silver-slate / pearlescent grey Student Octopus card body
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#c6d1d8');
      g.addColorStop(0.45, '#b2bfc9');
      g.addColorStop(1, '#92a2af');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Subtle brushed metallic shimmer across the card
      const sh = ctx.createLinearGradient(0, 0, w, h * 0.7);
      sh.addColorStop(0, 'rgba(255,255,255,0.34)');
      sh.addColorStop(0.45, 'rgba(255,255,255,0.08)');
      sh.addColorStop(0.7, 'rgba(255,255,255,0.24)');
      sh.addColorStop(1, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = sh;
      ctx.fillRect(0, 0, w, h);

      // Top-left: crisp "Octopus" wordmark + contactless wave ))) icon (matches real card & wall drawing)
      ctx.fillStyle = '#2d3742';
      ctx.font = '700 40px Helvetica, Arial, sans-serif';
      ctx.fillText('Octopus', 32, 76);
      // Contactless waves next to Octopus
      ctx.strokeStyle = '#2d3742';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      [11, 20, 29].forEach(r => {
        ctx.beginPath();
        ctx.arc(204, 64, r, -0.55, 0.55);
        ctx.stroke();
      });

      // CENTER: Authentic Diagonal Tilted Hong Kong Octopus Möbius "8" Ribbon Logo!
      // Sweeps diagonally from lower-left to upper-right with coral-orange-gold & teal-blue crossing loops
      ctx.save();
      ctx.translate(w * 0.50, h * 0.53);
      ctx.rotate(-0.46); // signature Hong Kong Octopus diagonal slant!

      const pts = [];
      const N = 160;
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        const denom = 1 + Math.sin(a) * Math.sin(a);
        const x = (176 * Math.cos(a)) / denom;
        const y = (176 * Math.sin(a) * Math.cos(a)) / denom * 1.48;
        pts.push([x, y]);
      }

      // Draw ribbon segment-by-segment with authentic Octopus color gradient:
      // Bottom-left -> Center -> Top-right (teal/ocean-blue inner loop) & Top-left -> Center -> Bottom-right (coral/orange/gold outer loop)
      function drawRibbonArc(iStart, iEnd, gradStops) {
        const pA = pts[iStart], pB = pts[iEnd];
        const lg = ctx.createLinearGradient(pA[0], pA[1], pB[0], pB[1]);
        gradStops.forEach(s => lg.addColorStop(s[0], s[1]));
        // Subtle dark border outline for crisp ribbon depth
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(32, 44, 56, 0.42)';
        ctx.lineWidth = 34;
        ctx.beginPath();
        for (let i = iStart; i <= iEnd; i++) {
          if (i === iStart) ctx.moveTo(pts[i][0], pts[i][1]);
          else ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.stroke();

        // Main vivid Octopus ribbon body
        ctx.strokeStyle = lg;
        ctx.lineWidth = 28;
        ctx.beginPath();
        for (let i = iStart; i <= iEnd; i++) {
          if (i === iStart) ctx.moveTo(pts[i][0], pts[i][1]);
          else ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.stroke();

        // Delicate glossy highlight ribbon along center
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        for (let i = iStart; i <= iEnd; i++) {
          if (i === iStart) ctx.moveTo(pts[i][0], pts[i][1]);
          else ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.stroke();
      }

      // Pass 1 (under-crossing): ocean-blue -> emerald-teal sweeping through center to upper-right loop
      drawRibbonArc(18, 98, [
        [0.0, '#2a8f82'],
        [0.45, '#3b9b90'],
        [0.82, '#4a85b8'],
        [1.0, '#5a94c4']
      ]);
      // Pass 2 (over-crossing): coral-red -> warm tangerine-orange -> golden yellow sweeping from lower-left across center to right loop!
      drawRibbonArc(96, 160, [
        [0.0, '#d9573b'],
        [0.45, '#eb8638'],
        [0.85, '#f2b844'],
        [1.0, '#f4c552']
      ]);
      drawRibbonArc(0, 22, [
        [0.0, '#f4c552'],
        [0.55, '#eb8e3a'],
        [1.0, '#3a9a8c']
      ]);
      ctx.restore();

      // Bottom-right: crisp "Student" + "學生" (matching real Personalised Student Octopus & wall drawing)
      ctx.fillStyle = '#26313c';
      ctx.textAlign = 'right';
      ctx.font = '600 32px Helvetica, Arial, sans-serif';
      ctx.fillText('Student', w - 34, h - 84);
      ctx.font = '600 34px "PingFang TC", "Noto Sans TC", "Songti SC", sans-serif';
      ctx.fillText('學生', w - 34, h - 38);
      ctx.textAlign = 'left';
    });

    const backTex = S.tex(512, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#c0cbd3');
      g.addColorStop(1, '#9eacba');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Dark metallic magnetic stripe
      ctx.fillStyle = '#2d3238';
      ctx.fillRect(0, 52, w, 74);
      // Signature panel
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(36, 174, w - 132, 72);
      ctx.strokeStyle = '#8b99a6';
      ctx.lineWidth = 2;
      ctx.strokeRect(36, 174, w - 132, 72);
      ctx.fillStyle = '#5a6774';
      ctx.font = 'italic 22px Georgia, serif';
      ctx.fillText('Personalised Student Octopus', 50, 218);
      // Card serial & Hong Kong Octopus footer
      ctx.fillStyle = '#33404d';
      ctx.font = '600 20px monospace';
      ctx.fillText('8202 6090 (8)', 36, 442);
      ctx.fillStyle = '#2d3742';
      ctx.font = '600 20px "PingFang TC", sans-serif';
      ctx.fillText('八達通 · HK', w - 156, 442);
    });

    const root = S.addGroup({ pos: [0, 0.04, 0], rot: [-0.06, -0.16, 0.06] });
    // Sleek metallic silver-slate card edge
    S.add(Geo.box(2.16, 1.36, 0.052), {
      parent: root, color: '#aebbc6', spec: 0.72, shininess: 60
    });
    // Front printed face
    S.add(Geo.box(2.14, 1.34, 0.01), {
      parent: root, pos: [0, 0, 0.028], tex: frontTex, spec: 0.78, shininess: 72
    });
    // Back printed face
    S.add(Geo.box(2.14, 1.34, 0.01), {
      parent: root, pos: [0, 0, -0.028], rot: [0, Math.PI, 0], tex: backTex, spec: 0.48, shininess: 42
    });

    return {
      isScene: false,
      camDist: 4.3,
      camY: 0.18,
      targetY: 0.02,
      bg: [0, 0, 0, 0],
      update(t) {
        root.pos[1] = 0.04 + Math.sin(t * 1.5) * 0.055;
      }
    };
  }

  /* 9: THE HIKING BOTTLE — 3D Matte Slate Insulated Water Bottle with Mountain Patch & Dew Drops */
  function buildBottle(gl, S) {
    const labelTex = S.tex(512, 512, (ctx, w, h) => {
      // Matte slate-blue powder-coated steel
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#5a7891');
      g.addColorStop(0.5, '#4b6880');
      g.addColorStop(1, '#3d576d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Subtle heroic trail scuffs
      ctx.strokeStyle = 'rgba(218, 228, 236, 0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(85, 340); ctx.lineTo(135, 355); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(395, 290); ctx.lineTo(430, 278); ctx.stroke();
      // Cream woven mountain badge centered on front (u = 0.5)
      const bx = w * 0.5 - 92, by = h * 0.40, bw = 184, bh = 128;
      ctx.fillStyle = '#f5ecd9';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#3c4d5c';
      ctx.lineWidth = 4;
      ctx.strokeRect(bx + 6, by + 6, bw - 12, bh - 12);
      // Mountain peak silhouette inside patch
      ctx.fillStyle = '#4c6b58';
      ctx.beginPath();
      ctx.moveTo(bx + 22, by + 92);
      ctx.lineTo(bx + 68, by + 34);
      ctx.lineTo(bx + 102, by + 70);
      ctx.lineTo(bx + 128, by + 46);
      ctx.lineTo(bx + 162, by + 92);
      ctx.closePath();
      ctx.fill();
      // Snow cap & sun
      ctx.fillStyle = '#d99a42';
      ctx.beginPath(); ctx.arc(bx + 136, by + 30, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a3d2f';
      ctx.font = '700 16px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TAI MO SHAN · 957M', w * 0.5, by + 114);
    });

    const root = S.addGroup({ pos: [0, -0.06, 0], rot: [0.05, 0.15, -0.04] });
    // Main bottle lathe silhouette (TOP -> BOTTOM for outward normals!)
    const bodyProf = [
      [0.24, 0.88],
      [0.27, 0.74],
      [0.44, 0.58],
      [0.49, 0.42],
      [0.48, -0.96],
      [0.44, -1.06]
    ];
    S.add(Geo.lathe(bodyProf, 36), {
      parent: root, rot: [0, Math.PI, 0], tex: labelTex, spec: 0.36, shininess: 32
    });
    // Brushed stainless steel bottom rim & neck collar
    S.add(Geo.cylinder(0.46, 0.43, 0.08, 32), {
      parent: root, pos: [0, -1.06, 0], color: '#c8cfd4', spec: 0.85, shininess: 72
    });
    S.add(Geo.cylinder(0.26, 0.27, 0.10, 28), {
      parent: root, pos: [0, 0.84, 0], color: '#cfd6db', spec: 0.85, shininess: 72
    });
    // Matte charcoal screw cap
    S.add(Geo.cylinder(0.265, 0.275, 0.26, 28), {
      parent: root, pos: [0, 1.02, 0], color: '#333b42', spec: 0.28, shininess: 24
    });
    // Carry loop ring on top of cap
    S.add(Geo.torus(0.15, 0.032, 22, 10), {
      parent: root, pos: [0, 1.22, 0], rot: [0.18, 0, 0], color: '#2b3238', spec: 0.3
    });
    // Glistening 3D condensation water droplets clinging to bottle
    const dropGeo = Geo.sphere(0.032, 0.044, 0.025, 12, 10);
    [[0.46, 0.22, 0.19], [-0.41, 0.05, 0.27], [0.35, -0.32, 0.34], [-0.28, 0.34, 0.40], [0.47, -0.58, -0.14]].forEach(dp => {
      S.add(dropGeo, {
        parent: root, pos: dp, color: '#d8f0fc', emissive: '#142834', spec: 0.95, shininess: 96
      });
    });

    return {
      isScene: false,
      camDist: 4.5,
      camY: 0.22,
      targetY: 0.04,
      bg: [0, 0, 0, 0],
      update(t) {
        root.pos[1] = -0.06 + Math.sin(t * 1.4) * 0.04;
      }
    };
  }

  /* 10: HUAQIANGBEI — Live 3D Modern Shenzhen Tech Metropolis (SEG Plaza + LED Plazas + Camera Movement) */
  function buildHuaqiangbei(gl, S) {
    // Sleek modern glass skyscraper curtain-wall texture (for flanking towers)
    const modernGlassTex = S.tex(256, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#5a88ad');
      g.addColorStop(0.5, '#86b5d6');
      g.addColorStop(1, '#456b8e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (let y = 12; y < h; y += 22) {
        ctx.fillStyle = 'rgba(222, 242, 255, 0.34)';
        ctx.fillRect(0, y, w, 10);
        for (let x = 10; x < w; x += 26) {
          if ((x * 7 + y * 13) % 5 === 0) {
            ctx.fillStyle = 'rgba(255, 244, 206, 0.62)';
            ctx.fillRect(x, y + 1, 14, 8);
          }
        }
      }
    });

    // Iconic SEG Plaza glass curtain wall with top coral SEG band
    const segGlassTex = S.tex(256, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#4f7fa6');
      g.addColorStop(0.5, '#76a8cc');
      g.addColorStop(1, '#3c6285');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (let y = 12; y < h; y += 22) {
        ctx.fillStyle = 'rgba(218, 240, 255, 0.34)';
        ctx.fillRect(0, y, w, 10);
        for (let x = 10; x < w; x += 26) {
          if ((x * 7 + y * 13) % 5 === 0) {
            ctx.fillStyle = 'rgba(255, 242, 198, 0.65)';
            ctx.fillRect(x, y + 1, 14, 8);
          }
        }
      }
      ctx.fillStyle = '#e65e46';
      ctx.fillRect(0, 44, w, 40);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 26px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SEG PLAZA', w * 0.5, 72);
    });

    const ledLeftTex = S.tex(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#148eb8');
      g.addColorStop(0.5, '#2ec2de');
      g.addColorStop(1, '#1d5fa6');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.beginPath();
      ctx.moveTo(42, 80); ctx.lineTo(118, 80); ctx.lineTo(148, 110);
      ctx.moveTo(w - 42, 175); ctx.lineTo(w - 118, 175); ctx.lineTo(w - 148, 145);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 54px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HQB TECH', w * 0.5, 134);
      ctx.fillStyle = '#dffaff';
      ctx.font = '600 22px Helvetica, Arial, sans-serif';
      ctx.fillText('ELECTRONICS WORLD', w * 0.5, 182);
    });

    const ledRightTex = S.tex(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#e36449');
      g.addColorStop(0.55, '#f29b52');
      g.addColorStop(1, '#c94959');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255, 250, 232, 0.5)';
      ctx.lineWidth = 4;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.fillStyle = '#fffaf2';
      ctx.font = '700 84px "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('华强北', w * 0.5, 136);
      ctx.fillStyle = '#fff0c4';
      ctx.font = '700 24px Helvetica, Arial, sans-serif';
      ctx.fillText('SHENZHEN · MODERN TECH AVE', w * 0.5, 196);
    });

    // Wide modern stone-paved Huaqiangbei Pedestrian Avenue
    S.add(Geo.box(8.8, 0.14, 8.8), { pos: [0, -1.24, 0], color: '#dfd8cc', spec: 0.14 });
    S.add(Geo.box(2.1, 0.15, 8.2), { pos: [0, -1.235, 0], color: '#eee8dc', spec: 0.16 });

    // ICONIC SEG PLAZA (octagonal soaring glass skyscraper at focal center-back)
    S.add(Geo.cylinder(0.64, 0.68, 3.35, 8), {
      pos: [0, 0.44, -2.0], tex: segGlassTex, spec: 0.72, shininess: 60
    });
    S.add(Geo.cylinder(0.48, 0.60, 0.22, 8), { pos: [0, 2.22, -2.0], color: '#d0dde8', spec: 0.6 });
    S.add(Geo.cylinder(0.018, 0.025, 0.62, 8), { pos: [-0.14, 2.62, -2.0], color: '#6b7b8c', spec: 0.8 });
    S.add(Geo.cylinder(0.018, 0.025, 0.50, 8), { pos: [0.14, 2.56, -2.0], color: '#6b7b8c', spec: 0.8 });

    // Flanking modern Shenzhen glass skyscrapers in background
    S.add(Geo.box(1.05, 2.45, 0.95), { pos: [-2.15, 0.0, -2.25], tex: modernGlassTex, spec: 0.65, shininess: 52 });
    S.add(Geo.box(1.0, 2.68, 0.95), { pos: [2.15, 0.12, -2.15], tex: modernGlassTex, spec: 0.65, shininess: 52 });

    // LEFT MODERN ELECTRONICS PLAZA + Sleek Front-Facing Cyan LED Billboard!
    S.add(Geo.box(1.55, 1.85, 2.45), { pos: [-2.15, -0.30, 0.15], color: '#e6eaee', spec: 0.35, shininess: 32 });
    S.add(Geo.box(1.42, 0.78, 0.07), {
      pos: [-2.10, 0.06, 1.41], tex: ledLeftTex, emissive: '#1e5e78', spec: 0.5
    });
    // Side avenue glass facade & warm lit ground-floor shops
    S.add(Geo.box(0.06, 1.25, 2.2), { pos: [-1.36, -0.22, 0.15], tex: modernGlassTex, spec: 0.65 });
    S.add(Geo.box(1.42, 0.42, 0.06), { pos: [-2.10, -0.92, 1.40], color: '#fff0c8', emissive: '#543c16', spec: 0.6 });

    // RIGHT MODERN DIGITAL PLAZA + Sleek Front-Facing Coral "华强北" LED Billboard!
    S.add(Geo.box(1.55, 1.98, 2.45), { pos: [2.15, -0.24, 0.15], color: '#dde5ed', spec: 0.38, shininess: 36 });
    S.add(Geo.box(1.42, 0.80, 0.07), {
      pos: [2.10, 0.10, 1.41], tex: ledRightTex, emissive: '#6e2c1a', spec: 0.5
    });
    S.add(Geo.box(0.06, 1.32, 2.2), { pos: [1.36, -0.18, 0.15], tex: modernGlassTex, spec: 0.65 });
    S.add(Geo.box(1.42, 0.42, 0.06), { pos: [2.10, -0.92, 1.40], color: '#fff0c8', emissive: '#543c16', spec: 0.6 });

    // Sleek Modern Glass Pedestrian Skybridge spanning cleanly across the avenue!
    S.add(Geo.box(2.8, 0.30, 0.54), {
      pos: [0, -0.12, -0.45], color: '#a8d8ee', emissive: '#1c3b4d', spec: 0.78, shininess: 68
    });
    S.add(Geo.box(2.84, 0.05, 0.58), {
      pos: [0, -0.28, -0.45], color: '#f2be62', emissive: '#5e3f10', spec: 0.6
    });

    // Manicured modern boulevard trees & glowing curved streetlamps along the wide promenade
    [-1.02, 1.02].forEach(x => {
      [-0.75, 0.55, 1.75].forEach(z => {
        S.add(Geo.cylinder(0.03, 0.04, 0.36, 8), { pos: [x, -1.0, z], color: '#6b523c' });
        S.add(Geo.sphere(0.19, 0.21, 0.19, 12, 10), { pos: [x, -0.74, z], color: '#6b9462', spec: 0.06 });
      });
      S.add(Geo.cylinder(0.016, 0.02, 0.72, 8), { pos: [x * 0.88, -0.82, 1.15], color: '#4c5763', spec: 0.6 });
      S.add(Geo.sphere(0.06, 0.05, 0.06, 10, 8), {
        pos: [x * 0.78, -0.46, 1.15], color: '#fff0c2', emissive: '#a87d2e'
      });
    });

    // Dynamic little glowing urban energy / shopper light beads gliding along pedestrian street
    const beads = [];
    for (let i = 0; i < 18; i++) {
      beads.push({
        x: (Math.random() - 0.5) * 1.45,
        z0: (Math.random() - 0.5) * 4.6,
        sp: (i % 2 ? 0.38 : -0.34) * (0.7 + Math.random() * 0.5),
        col: i % 3 === 0 ? [0.42, 0.88, 1.0] : (i % 3 === 1 ? [1.0, 0.76, 0.38] : [1.0, 0.52, 0.42])
      });
    }

    return {
      isScene: true,
      camDist: 5.8,
      camY: 0.85,
      targetY: 0.36,
      bg: [0.85, 0.90, 0.95, 1.0],
      keyDir: [0.55, 0.88, 0.6],
      cameraPath(t) {
        // Smooth cinematic avenue pan showcasing wide pedestrian street, both LED facades & soaring SEG Plaza!
        const pan = Math.sin(t * 0.28);
        return {
          eye: [pan * 1.55, 0.62 + Math.sin(t * 0.34) * 0.28, 5.45 - Math.cos(t * 0.28) * 0.45],
          target: [pan * 0.15, 0.38 + Math.cos(t * 0.24) * 0.12, -0.45]
        };
      },
      particles(t, push) {
        beads.forEach(b => {
          const z = (((b.z0 + t * b.sp) + 2.4) % 4.8 + 4.8) % 4.8 - 2.4;
          push(b.x, -1.08, z, b.col[0], b.col[1], b.col[2], 0.85, 0.14);
        });
      }
    };
  }

  /* 11: FIREWORKS, VICTORIA BAY — Live Animated Hong Kong Night Harbour + Blooming Fireworks! */
  function buildFireworks(gl, S) {
    // Lit night skyscraper facade texture
    const hkWinTex = S.tex(256, 512, (ctx, w, h) => {
      ctx.fillStyle = '#182236';
      ctx.fillRect(0, 0, w, h);
      for (let y = 10; y < h - 10; y += 16) {
        for (let x = 10; x < w - 10; x += 20) {
          const r = (x * 37 + y * 17) % 11;
          if (r < 5) {
            ctx.fillStyle = r === 0 ? '#8adcf5' : (r === 1 ? '#ffd88a' : '#fff0c8');
            ctx.fillRect(x, y, 11, 7);
          }
        }
      }
    });

    // Bank of China Tower iconic lit diagonal X-truss facade texture
    const bocTex = S.tex(256, 512, (ctx, w, h) => {
      ctx.fillStyle = '#141e33';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#9fe6ff';
      ctx.lineWidth = 6;
      for (let y = 0; y < h; y += 128) {
        ctx.strokeRect(4, y, w - 8, 128);
        ctx.beginPath();
        ctx.moveTo(4, y); ctx.lineTo(w - 4, y + 128);
        ctx.moveTo(w - 4, y); ctx.lineTo(4, y + 128);
        ctx.stroke();
      }
    });

    // Deep midnight Victoria Harbour rippling water plane
    const water = S.add(Geo.box(10.6, 0.08, 7.0), {
      pos: [0, -1.12, 0.6], color: '#14233d', emissive: '#081226', spec: 0.9, shininess: 72
    });
    // Illuminated waterfront promenade embankment grounding the skyline
    S.add(Geo.box(6.2, 0.14, 0.8), {
      pos: [0, -1.04, -1.35], color: '#263047', emissive: '#1e1c28', spec: 0.25
    });
    S.add(Geo.box(5.9, 0.03, 0.06), {
      pos: [0, -0.96, -0.96], color: '#ffdf9e', emissive: '#946e2e'
    });

    // Victoria Peak dark mountain silhouette pushed cleanly behind all skyscrapers
    S.add(Geo.sphere(4.8, 1.35, 1.2, 22, 12), {
      pos: [-0.3, -0.78, -3.15], color: '#131b2e', emissive: '#050914', spec: 0.02
    });

    // ICONIC HONG KONG ISLAND WATERFRONT SKYLINE
    const towers = [
      { x: -2.42, w: 0.40, h: 1.05, z: -1.38 },
      { x: -1.90, w: 0.44, h: 1.42, z: -1.30 },
      { x: -1.34, w: 0.38, h: 1.18, z: -1.42 },
      // Two IFC (signature tall tapered skyscraper)
      { x: -0.72, w: 0.48, h: 2.02, z: -1.26, crown: true },
      { x: -0.10, w: 0.42, h: 1.28, z: -1.40 },
      // Bank of China Tower (signature glowing X-bracing)
      { x: 0.54, w: 0.44, h: 1.88, z: -1.28, boc: true },
      { x: 1.14, w: 0.46, h: 1.44, z: -1.36 },
      // Central Plaza (spire tower)
      { x: 1.74, w: 0.42, h: 1.74, z: -1.30, spire: true },
      { x: 2.32, w: 0.44, h: 1.12, z: -1.40 }
    ];
    towers.forEach(tw => {
      S.add(Geo.box(tw.w, tw.h, 0.42), {
        pos: [tw.x, -1.04 + tw.h * 0.5, tw.z],
        tex: tw.boc ? bocTex : hkWinTex,
        emissive: tw.boc ? '#22445c' : '#2a241c',
        spec: 0.45
      });
      if (tw.boc || tw.spire) {
        S.add(Geo.cylinder(0.01, 0.02, 0.46, 6), {
          pos: [tw.x, -1.04 + tw.h + 0.22, tw.z], color: '#bdeeff', emissive: '#62b6d8'
        });
      }
      if (tw.crown) {
        S.add(Geo.box(tw.w * 0.85, 0.12, 0.36), {
          pos: [tw.x, -1.04 + tw.h + 0.06, tw.z], color: '#ffe5a8', emissive: '#6e5828'
        });
      }
    });

    // Cute lit Hong Kong Star Ferry gliding peacefully across Victoria Harbour!
    const ferry = S.addGroup({ pos: [-1.4, -0.99, 0.55] });
    S.add(Geo.box(0.56, 0.10, 0.22), { parent: ferry, color: '#2b5e46', spec: 0.2 });
    S.add(Geo.box(0.46, 0.12, 0.20), { parent: ferry, pos: [0, 0.10, 0], color: '#f7f1e1', emissive: '#4d4128' });
    S.add(Geo.cylinder(0.035, 0.04, 0.12, 8), { parent: ferry, pos: [0, 0.20, 0], color: '#e6c15a', emissive: '#4a3610' });

    // Twinkling stars in the Victoria Harbour night sky
    const stars = [];
    for (let i = 0; i < 48; i++) {
      stars.push({
        x: (Math.random() - 0.5) * 8.4,
        y: 0.55 + Math.random() * 2.6,
        z: -2.4 - Math.random() * 1.4,
        ph: Math.random() * Math.PI * 2,
        sz: 0.07 + Math.random() * 0.08
      });
    }

    // LIVE MULTI-STAGE BLOOMING FIREWORKS SIMULATION (radiant chrysanthemum & willow bursts!)
    const PALETTES = [
      [[1.00, 0.82, 0.32], [1.00, 0.54, 0.22]], // Radiant gold & warm amber
      [[1.00, 0.38, 0.48], [1.00, 0.76, 0.58]], // Rose crimson & warm coral
      [[0.38, 0.86, 1.00], [0.84, 0.96, 1.00]], // Victoria sapphire & silver
      [[0.96, 0.58, 1.00], [1.00, 0.88, 0.50]], // Lavender-rose & champagne gold
      [[0.46, 0.96, 0.72], [1.00, 0.92, 0.56]]  // Jade-mint & warm gold
    ];

    const bursts = [];
    const SLOTS_X = [-1.75, -0.55, 0.65, 1.75, 0.05];
    function spawnBurst(slot, now) {
      const pal = PALETTES[slot % PALETTES.length];
      const cx = SLOTS_X[slot % SLOTS_X.length] + (Math.random() - 0.5) * 0.38;
      const cy = 1.25 + (slot % 3) * 0.34 + Math.random() * 0.25;
      const cz = -0.35 - Math.random() * 0.55;
      const count = 48;
      const sparks = [];
      for (let i = 0; i < count; i++) {
        const yDir = 1 - (i / (count - 1)) * 2;
        const r = Math.sqrt(Math.max(0, 1 - yDir * yDir));
        const theta = i * 2.39996;
        const speed = (0.95 + Math.random() * 0.38) * (i % 3 === 0 ? 0.62 : 1.08);
        sparks.push({
          vx: Math.cos(theta) * r * speed,
          vy: yDir * speed,
          vz: Math.sin(theta) * r * speed,
          c: i % 3 === 0 ? pal[1] : pal[0],
          sz: 0.11 + Math.random() * 0.09
        });
      }
      return {
        born: now,
        riseDur: 0.55 + Math.random() * 0.22,
        bloomDur: 2.6 + Math.random() * 0.5,
        cx, cy, cz,
        pal,
        sparks
      };
    }

    // Stagger 5 live continuous firework bursts so 3-4 radiant flowers bloom across the sky simultaneously!
    for (let i = 0; i < 5; i++) {
      bursts.push(spawnBurst(i, -0.75 - i * 0.55));
    }

    return {
      isScene: true,
      camDist: 5.5,
      camY: 0.58,
      targetY: 0.52,
      bg: [0.05, 0.08, 0.17, 1.0],
      keyDir: [0.2, 0.9, 0.5],
      keyCol: [0.75, 0.80, 0.96],
      skyCol: [0.22, 0.28, 0.46],
      groundCol: [0.10, 0.14, 0.24],
      cameraPath(t) {
        const sway = Math.sin(t * 0.22);
        return {
          eye: [sway * 1.15, 0.48 + Math.sin(t * 0.3) * 0.16, 5.25 + Math.cos(t * 0.22) * 0.3],
          target: [sway * 0.22, 0.54, -0.75]
        };
      },
      update(t) {
        water.pos[1] = -1.12 + Math.sin(t * 2.0) * 0.012;
        const fx = ((t * 0.22 + 2.6) % 5.2) - 2.6;
        ferry.pos[0] = fx;
        ferry.pos[1] = -0.99 + Math.sin(t * 2.6) * 0.018;
      },
      particles(t, push) {
        stars.forEach(st => {
          const tw = 0.45 + 0.55 * Math.sin(t * 2.2 + st.ph);
          push(st.x, st.y, st.z, 0.95, 0.97, 1.0, tw * 0.72, st.sz);
        });
        for (let bi = 0; bi < bursts.length; bi++) {
          let b = bursts[bi];
          let age = t - b.born;
          if (age > b.riseDur + b.bloomDur) {
            b = bursts[bi] = spawnBurst(bi + Math.floor(t), t);
            age = 0;
          }
          if (age < 0) continue;

          if (age < b.riseDur) {
            const k = age / b.riseDur;
            const ease = 1 - Math.pow(1 - k, 2.2);
            const ry = -0.95 + (b.cy + 0.95) * ease;
            push(b.cx, ry, b.cz, 1.0, 0.92, 0.65, 0.95, 0.18);
            push(b.cx, ry - 0.16, b.cz, b.pal[0][0], b.pal[0][1], b.pal[0][2], 0.55, 0.12);
          } else {
            const bt = age - b.riseDur;
            const u = bt / b.bloomDur;
            const fade = Math.max(0, 1 - Math.pow(u, 1.55));
            if (u < 0.14) {
              const fl = (1 - u / 0.14);
              push(b.cx, b.cy, b.cz, 1.0, 0.98, 0.88, fl * 0.85, 0.45 * fl);
            }
            const drag = 1 - Math.exp(-bt * 1.75);
            const grav = 0.22 * bt * bt;
            for (let si = 0; si < b.sparks.length; si++) {
              const sp = b.sparks[si];
              const px = b.cx + sp.vx * drag * 1.25;
              const py = b.cy + sp.vy * drag * 1.25 - grav;
              const pz = b.cz + sp.vz * drag * 1.25;
              const twinkle = 0.75 + 0.25 * Math.sin(t * 16 + si * 2.1);
              const alpha = fade * twinkle;
              if (alpha > 0.03) {
                push(px, py, pz, sp.c[0], sp.c[1], sp.c[2], alpha, sp.sz * (0.65 + fade * 0.55));
                if (si % 2 === 0 && u > 0.06) {
                  const btPrev = Math.max(0, bt - 0.14);
                  const dragPrev = 1 - Math.exp(-btPrev * 1.75);
                  const tx = b.cx + sp.vx * dragPrev * 1.25;
                  const ty = b.cy + sp.vy * dragPrev * 1.25 - 0.22 * btPrev * btPrev;
                  const tz = b.cz + sp.vz * dragPrev * 1.25;
                  push(tx, ty, tz, sp.c[0], sp.c[1], sp.c[2], alpha * 0.46, sp.sz * 0.58);
                }
                if (si % 4 === 0) {
                  const rWave = Math.sin(t * 4.5 + si) * 0.08;
                  push(px + rWave, -1.06, pz + 1.1 + (py + 0.2) * 0.25,
                    sp.c[0], sp.c[1], sp.c[2], alpha * 0.36, sp.sz * 0.9);
                }
              }
            }
          }
        }
      }
    };
  }

  const BUILDERS = [
    buildCat,
    buildNotebook,
    buildGreatWall,
    buildDress,
    buildLangqiao,
    buildSunflower,
    buildEars,
    buildStar,
    buildOctopus,
    buildBottle,
    buildHuaqiangbei,
    buildFireworks
  ];

  /* =========================================================================
     CONTROLLER: Mounts on <canvas>, handles 360° hover auto-turn & orbit drag
     ========================================================================= */
  function createViewer(canvas, opts) {
    opts = opts || {};
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false }) ||
               canvas.getContext('experimental-webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
    if (!gl) return null;

    const meshProg = compileProgram(gl, MESH_VS, MESH_FS);
    const partProg = compileProgram(gl, PARTICLE_VS, PARTICLE_FS);

    const mLoc = {
      pos: gl.getAttribLocation(meshProg, 'aPos'),
      nrm: gl.getAttribLocation(meshProg, 'aNrm'),
      uv: gl.getAttribLocation(meshProg, 'aUv'),
      mvp: gl.getUniformLocation(meshProg, 'uMVP'),
      model: gl.getUniformLocation(meshProg, 'uModel'),
      nrmMat: gl.getUniformLocation(meshProg, 'uNormalMat'),
      color: gl.getUniformLocation(meshProg, 'uColor'),
      alpha: gl.getUniformLocation(meshProg, 'uAlpha'),
      emissive: gl.getUniformLocation(meshProg, 'uEmissive'),
      spec: gl.getUniformLocation(meshProg, 'uSpec'),
      shininess: gl.getUniformLocation(meshProg, 'uShininess'),
      camPos: gl.getUniformLocation(meshProg, 'uCamPos'),
      keyDir: gl.getUniformLocation(meshProg, 'uKeyDir'),
      keyCol: gl.getUniformLocation(meshProg, 'uKeyCol'),
      skyCol: gl.getUniformLocation(meshProg, 'uSkyCol'),
      groundCol: gl.getUniformLocation(meshProg, 'uGroundCol'),
      rimCol: gl.getUniformLocation(meshProg, 'uRimCol'),
      useTex: gl.getUniformLocation(meshProg, 'uUseTex'),
      tex: gl.getUniformLocation(meshProg, 'uTex')
    };

    const pLoc = {
      pos: gl.getAttribLocation(partProg, 'aPos'),
      col: gl.getAttribLocation(partProg, 'aCol'),
      size: gl.getAttribLocation(partProg, 'aSize'),
      vp: gl.getUniformLocation(partProg, 'uVP'),
      dpr: gl.getUniformLocation(partProg, 'uDpr')
    };

    const MAX_P = 640;
    const pPosArr = new Float32Array(MAX_P * 3);
    const pColArr = new Float32Array(MAX_P * 4);
    const pSizeArr = new Float32Array(MAX_P);
    const pPosBuf = gl.createBuffer();
    const pColBuf = gl.createBuffer();
    const pSizeBuf = gl.createBuffer();

    let sceneHelper = null;
    let current = null;
    let raf = 0;
    let lastNow = 0;
    let elapsed = 0;
    let yaw = 0;
    let pitch = 0.08;
    let spinSpeed = 0;
    let hover = false;
    let dragging = false;
    let activeIndex = -1;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(2, Math.round(rect.width * dpr));
      const h = Math.max(2, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      return { w, h, dpr };
    }

    function load(index) {
      if (sceneHelper) { sceneHelper.destroy(); sceneHelper = null; }
      current = null;
      activeIndex = index;
      elapsed = 0;
      lastNow = 0;
      yaw = 0;
      pitch = 0.08;
      spinSpeed = 0;
      const builder = BUILDERS[index];
      if (!builder) return null;
      sceneHelper = createSceneHelpers(gl);
      current = builder(gl, sceneHelper);
      return current;
    }

    function frame(now) {
      if (!current || !sceneHelper) { raf = 0; return; }
      const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0.016;
      lastNow = now;
      elapsed += dt;

      const sz = resize();
      const bg = current.bg || [0, 0, 0, 0];
      gl.clearColor(bg[0], bg[1], bg[2], bg[3]);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);

      // Update object rotation / hover auto-turn
      if (!current.isScene) {
        if (current.noSpin) {
          // Gentle front-facing showcase (e.g. 3D Emoji with pierced ears — never spins around!)
          spinSpeed = 0;
          const goalY = hover ? Math.sin(elapsed * 1.8) * 0.22 : 0;
          yaw += (goalY - yaw) * Math.min(1, dt * 4.5);
          pitch += (0.06 - pitch) * Math.min(1, dt * 4.0);
        } else if (dragging) {
          spinSpeed = 0;
        } else if (hover) {
          // Smooth 360° all-round museum turntable rotation (~46 deg/sec)
          const targetSp = 0.82;
          spinSpeed += (targetSp - spinSpeed) * Math.min(1, dt * 5.2);
          yaw += spinSpeed * dt;
        } else {
          spinSpeed *= Math.max(0, 1 - dt * 5.5);
          // Calm museum showcase idle sway
          const nearest = Math.round(yaw / (Math.PI * 2)) * (Math.PI * 2);
          const sway = Math.sin(elapsed * 0.78) * 0.16;
          yaw += (nearest + sway - yaw) * Math.min(1, dt * 3.0);
          pitch += (0.08 - pitch) * Math.min(1, dt * 3.5);
        }
      } else {
        if (hover && !dragging) {
          yaw += 0.24 * dt;
        }
      }

      if (current.update) current.update(elapsed, dt);

      // Compute camera
      const aspect = sz.w / Math.max(1, sz.h);
      const proj = M4.perspective(current.isScene ? 0.68 : 0.56, aspect, 0.1, 40);
      let eye, target;
      if (current.isScene && current.cameraPath) {
        const cp = current.cameraPath(elapsed);
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        const dx = cp.eye[0] - cp.target[0], dz = cp.eye[2] - cp.target[2];
        eye = [
          cp.target[0] + dx * cy - dz * sy,
          cp.eye[1] + (pitch - 0.08) * 1.4,
          cp.target[2] + dx * sy + dz * cy
        ];
        target = cp.target;
      } else {
        const dist = current.camDist || 4.5;
        const clampedPitch = Math.max(-0.55, Math.min(0.65, pitch));
        eye = [0, (current.camY || 0.25) + Math.sin(clampedPitch) * 1.4, dist * Math.cos(clampedPitch * 0.6)];
        target = [0, current.targetY || 0, 0];
      }
      const view = M4.lookAt(eye, target, [0, 1, 0]);
      const vp = M4.mul(proj, view);

      // Root transform: for sculpted 3D objects, spin the object itself smoothly!
      const rootMat = current.isScene
        ? M4.id()
        : M4.trs([0, Math.sin(elapsed * 1.1) * 0.025, 0], [0, yaw, 0], [1, 1, 1]);
      sceneHelper.updateWorlds(rootMat);

      // Render 3D meshes
      gl.useProgram(meshProg);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform3fv(mLoc.camPos, eye);
      gl.uniform3fv(mLoc.keyDir, current.keyDir || [0.65, 0.85, 0.72]);
      gl.uniform3fv(mLoc.keyCol, current.keyCol || [1.0, 0.96, 0.88]);
      gl.uniform3fv(mLoc.skyCol, current.skyCol || [0.98, 0.95, 0.89]);
      gl.uniform3fv(mLoc.groundCol, current.groundCol || [0.76, 0.68, 0.58]);
      gl.uniform3fv(mLoc.rimCol, current.rimCol || [1.0, 0.92, 0.76]);
      gl.uniform1i(mLoc.tex, 0);

      for (let i = 0; i < sceneHelper.meshes.length; i++) {
        const m = sceneHelper.meshes[i];
        if (m.cull) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); }
        else gl.disable(gl.CULL_FACE);

        const mvp = M4.mul(vp, m._world);
        gl.uniformMatrix4fv(mLoc.mvp, false, mvp);
        gl.uniformMatrix4fv(mLoc.model, false, m._world);
        gl.uniformMatrix3fv(mLoc.nrmMat, false, M4.normalMat3(m._world));
        gl.uniform3fv(mLoc.color, m.color);
        gl.uniform1f(mLoc.alpha, m.alpha);
        gl.uniform3fv(mLoc.emissive, m.emissive);
        gl.uniform1f(mLoc.spec, m.spec);
        gl.uniform1f(mLoc.shininess, m.shininess);
        if (m.tex) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, m.tex);
          gl.uniform1f(mLoc.useTex, 1);
        } else {
          gl.uniform1f(mLoc.useTex, 0);
        }

        gl.bindBuffer(gl.ARRAY_BUFFER, m.gpu.pb);
        gl.enableVertexAttribArray(mLoc.pos);
        gl.vertexAttribPointer(mLoc.pos, 3, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, m.gpu.nb);
        gl.enableVertexAttribArray(mLoc.nrm);
        gl.vertexAttribPointer(mLoc.nrm, 3, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, m.gpu.ub);
        gl.enableVertexAttribArray(mLoc.uv);
        gl.vertexAttribPointer(mLoc.uv, 2, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.gpu.ib);
        gl.drawElements(gl.TRIANGLES, m.gpu.count, gl.UNSIGNED_SHORT, 0);
      }

      // Render additive glowing particles (fireworks, stars, sparkles, urban glow)
      if (current.particles) {
        let pCount = 0;
        const push = function (x, y, z, r, g, b, a, size) {
          if (pCount >= MAX_P) return;
          const p3 = pCount * 3, p4 = pCount * 4;
          if (!current.isScene) {
            // transform particle with rootMat Y rotation so sparkles spin with 3D object
            const cy = Math.cos(yaw), sy = Math.sin(yaw);
            pPosArr[p3] = x * cy + z * sy;
            pPosArr[p3 + 1] = y;
            pPosArr[p3 + 2] = -x * sy + z * cy;
          } else {
            pPosArr[p3] = x; pPosArr[p3 + 1] = y; pPosArr[p3 + 2] = z;
          }
          pColArr[p4] = r; pColArr[p4 + 1] = g; pColArr[p4 + 2] = b; pColArr[p4 + 3] = a;
          pSizeArr[pCount] = size;
          pCount++;
        };
        current.particles(elapsed, push);

        if (pCount > 0) {
          gl.useProgram(partProg);
          gl.depthMask(false);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
          gl.uniformMatrix4fv(pLoc.vp, false, vp);
          gl.uniform1f(pLoc.dpr, sz.dpr);

          gl.bindBuffer(gl.ARRAY_BUFFER, pPosBuf);
          gl.bufferData(gl.ARRAY_BUFFER, pPosArr.subarray(0, pCount * 3), gl.DYNAMIC_DRAW);
          gl.enableVertexAttribArray(pLoc.pos);
          gl.vertexAttribPointer(pLoc.pos, 3, gl.FLOAT, false, 0, 0);

          gl.bindBuffer(gl.ARRAY_BUFFER, pColBuf);
          gl.bufferData(gl.ARRAY_BUFFER, pColArr.subarray(0, pCount * 4), gl.DYNAMIC_DRAW);
          gl.enableVertexAttribArray(pLoc.col);
          gl.vertexAttribPointer(pLoc.col, 4, gl.FLOAT, false, 0, 0);

          gl.bindBuffer(gl.ARRAY_BUFFER, pSizeBuf);
          gl.bufferData(gl.ARRAY_BUFFER, pSizeArr.subarray(0, pCount), gl.DYNAMIC_DRAW);
          gl.enableVertexAttribArray(pLoc.size);
          gl.vertexAttribPointer(pLoc.size, 1, gl.FLOAT, false, 0, 0);

          gl.drawArrays(gl.POINTS, 0, pCount);
          gl.depthMask(true);
        }
      }

      if (opts.onFrame) opts.onFrame({ yaw, pitch, isScene: current.isScene, index: activeIndex });
      raf = requestAnimationFrame(frame);
    }

    return {
      open(index) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        const meta = load(index);
        if (!meta) return null;
        raf = requestAnimationFrame(frame);
        return meta;
      },
      stop() {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        hover = false;
        dragging = false;
        if (sceneHelper) { sceneHelper.destroy(); sceneHelper = null; }
        current = null;
      },
      setHover(on) { hover = !!on; },
      setDragging(on) { dragging = !!on; },
      dragBy(dx, dy) {
        if (current && current.noSpin) {
          yaw = Math.max(-0.45, Math.min(0.45, yaw + dx * 0.008));
          pitch = Math.max(-0.32, Math.min(0.36, pitch + dy * 0.006));
          return;
        }
        yaw += dx * 0.011;
        pitch = Math.max(-0.52, Math.min(0.62, pitch + dy * 0.008));
      },
      getState() {
        return {
          index: activeIndex,
          yawDeg: +(yaw * 180 / Math.PI).toFixed(1),
          isScene: !!(current && current.isScene),
          hover,
          dragging
        };
      }
    };
  }

  global.Museum3D = { createViewer };
})(window);
