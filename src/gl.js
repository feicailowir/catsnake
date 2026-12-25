// Minimal WebGL2 textured triangle-mesh renderer, adapted from HachiPet's web/gl.js (MIT).
// Coordinates are logical arena pixels (y downward).

const VS = `#version 300 es
in vec2 p;
in vec2 t;
uniform vec4 box;
out vec2 uv;
void main() {
  uv = t;
  vec2 q = (p - box.xy) / box.zw * 2.0 - 1.0;
  gl_Position = vec4(q.x, -q.y, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision mediump float;
in vec2 uv;
uniform sampler2D s;
uniform float a;
out vec4 o;
void main() {
  o = texture(s, uv, -0.35) * a;
}`;

export class GL {
  constructor(canvas) {
    this.c = canvas;
    const g = (this.g = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
    }));
    if (!g) {
      throw new Error('当前浏览器不支持 WebGL2，无法渲染长条猫网格。');
    }

    const pr = (this.pr = g.createProgram());
    for (const [kind, src] of [
      [g.VERTEX_SHADER, VS],
      [g.FRAGMENT_SHADER, FS],
    ]) {
      const sh = g.createShader(kind);
      g.shaderSource(sh, src);
      g.compileShader(sh);
      if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) {
        throw new Error(g.getShaderInfoLog(sh) || 'Shader compile error');
      }
      g.attachShader(pr, sh);
    }

    g.linkProgram(pr);
    if (!g.getProgramParameter(pr, g.LINK_STATUS)) {
      throw new Error(g.getProgramInfoLog(pr) || 'Shader link error');
    }
    g.useProgram(pr);

    this.uBox = g.getUniformLocation(pr, 'box');
    this.uA = g.getUniformLocation(pr, 'a');
    this.vbo = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, this.vbo);

    for (const [name, offset] of [
      ['p', 0],
      ['t', 8],
    ]) {
      const loc = g.getAttribLocation(pr, name);
      g.enableVertexAttribArray(loc);
      g.vertexAttribPointer(loc, 2, g.FLOAT, false, 16, offset);
    }

    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    this.buf = new Float32Array(4096);
  }

  texture(src) {
    const g = this.g;
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src);
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    return t;
  }

  begin(w, h, dpr) {
    const g = this.g;
    const W = Math.max(1, Math.round(w * dpr));
    const H = Math.max(1, Math.round(h * dpr));
    if (this.c.width !== W || this.c.height !== H) {
      this.c.width = W;
      this.c.height = H;
    }
    g.viewport(0, 0, W, H);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    g.uniform4f(this.uBox, 0, 0, w, h);
  }

  // rows: array of rows of [x, y, u, v] vertices
  mesh(tex, rows, alpha = 1) {
    if (!tex || !rows || rows.length < 2) return;
    const g = this.g;
    const n = rows[0].length - 1;
    const need = (rows.length - 1) * n * 24;
    if (this.buf.length < need) {
      this.buf = new Float32Array(need * 2);
    }
    const o = this.buf;
    let k = 0;
    const put = (p) => {
      o[k++] = p[0];
      o[k++] = p[1];
      o[k++] = p[2];
      o[k++] = p[3];
    };
    for (let i = 0; i + 1 < rows.length; i++) {
      const A = rows[i];
      const B = rows[i + 1];
      for (let j = 0; j < n; j++) {
        put(A[j]);
        put(A[j + 1]);
        put(B[j]);
        put(B[j]);
        put(A[j + 1]);
        put(B[j + 1]);
      }
    }
    g.bindTexture(g.TEXTURE_2D, tex);
    g.uniform1f(this.uA, alpha);
    g.bufferData(g.ARRAY_BUFFER, o.subarray(0, k), g.STREAM_DRAW);
    g.drawArrays(g.TRIANGLES, 0, k / 4);
  }

  deleteTexture(tex) {
    if (tex) this.g.deleteTexture(tex);
  }
}
