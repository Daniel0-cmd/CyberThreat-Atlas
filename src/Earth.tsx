import { useEffect, useRef, useState } from "react";
import {
  geoEquirectangular,
  geoOrthographic,
  geoGraticule10,
  geoPath,
  geoContains,
  geoDistance,
} from "d3-geo";
import { feature } from "topojson-client";
import world from "world-atlas/countries-110m.json";
// Natural Earth 1:10m via world-atlas, omitted at 1:110m.
import malta from "./malta.json";
import * as T from "three";
import {
  Plus,
  Minus,
  RotateCcw,
  Orbit,
  Maximize,
  Minimize,
} from "lucide-react";
const countries: any = feature(world as any, world.objects.countries as any);
countries.features.push(malta);
const grid = geoGraticule10();
const rad = Math.PI / 180;
function paint(c: CanvasRenderingContext2D, p: any) {
  const path = geoPath(p, c);
  c.beginPath();
  path(countries);
  c.fillStyle = "#194066";
  c.fill();
  c.strokeStyle = "#5082a9";
  c.lineWidth = 0.85;
  c.stroke();
  c.beginPath();
  path(grid);
  c.strokeStyle = "#87bfff22";
  c.stroke();
}
function graphics(canvas: HTMLCanvasElement) {
  if (!canvas.getContext("webgl2", { alpha: true, antialias: true }))
    return null;
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  const map = document.createElement("canvas");
  map.width = 3072;
  map.height = 1536;
  const ctx = map.getContext("2d")!;
  ctx.fillStyle = "#071b34";
  ctx.fillRect(0, 0, map.width, map.height);
  paint(
    ctx,
    geoEquirectangular()
      .scale(map.width / (2 * Math.PI))
      .translate([1536, 768]),
  );
  const texture = new T.CanvasTexture(map);
  texture.colorSpace = T.SRGBColorSpace;
  const globe = new T.Mesh(
    new T.SphereGeometry(1, 128, 96),
    new T.MeshBasicMaterial({ map: texture }),
  );
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  scene.add(globe);
  camera.position.z = 3;
  return {
    draw(w, h, r, lon, lat) {
      if (canvas.width !== w || canvas.height !== h)
        renderer.setSize(w, h, false);
      Object.assign(camera, {
        left: -w / 2 / r,
        right: w / 2 / r,
        top: h / 2 / r,
        bottom: -h / 2 / r,
      });
      camera.updateProjectionMatrix();
      globe.rotation.set(lat * rad, (lon - 90) * rad, 0, "XYZ");
      renderer.render(scene, camera);
    },
    dispose() {
      texture.dispose();
      globe.geometry.dispose();
      globe.material.dispose();
      renderer.dispose();
    },
  };
}
export default function Earth(props: any) {
  const bg = useRef<HTMLCanvasElement>(null),
    front = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [spin, toggle] = useState(!reduced);
  const spinning = useRef(spin);
  spinning.current = spin;
  const controls = useRef<any>({});
  useEffect(() => {
    const canvas = front.current!,
      ctx = canvas.getContext("2d")!,
      gl = graphics(bg.current!);
    const p = geoOrthographic();
    let lon = -9,
      lat = 23,
      z = 1,
      target = null,
      prev = 0,
      frame = 0,
      last = performance.now(),
      dirty = true,
      hits = [],
      drag = false,
      oldProps = null,
      focus = null;
    const pointers = new Map<number, number[]>();
    const distance = () => {
      const [a, b] = Array.from(pointers.values());
      return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
    };
    const clamp = (n, limit) => Math.min(limit, Math.max(-limit, n));
    const radius = () =>
      Math.min(canvas.clientWidth * 0.46, canvas.clientHeight * 0.445) * z;
    const gesture = geoOrthographic();
    // Invert the previous pointer, then solve the north-up orthographic
    // projection for the centre that puts that location under the new pointer.
    function move(from: number[], to: number[], factor = 1) {
      const w = canvas.clientWidth / 2,
        h = canvas.clientHeight / 2,
        r = radius();
      const anchor = gesture
        .translate([w, h])
        .scale(r)
        .rotate([-lon, -lat])
        .invert([from[0], from[1]]);
      z = Math.max(0.65, Math.min(6, z * factor));
      if (anchor && Math.hypot(from[0] - w, from[1] - h) < r * 0.985) {
        const phi = anchor[1] * rad;
        const x = clamp((to[0] - w) / radius(), Math.cos(phi));
        const y = clamp((h - to[1]) / radius(), Math.sqrt(1 - x * x));
        const angle = Math.asin(clamp(x / Math.max(1e-10, Math.cos(phi)), 1));
        const delta =
          Math.cos((anchor[0] - lon) * rad) < 0 ? Math.PI - angle : angle;
        lon = anchor[0] - delta / rad;
        lat = clamp(
          (Math.atan2(Math.sin(phi), Math.cos(phi) * Math.cos(delta)) -
            Math.asin(clamp(y / Math.max(1e-10, Math.sqrt(1 - x * x)), 1))) /
            rad,
          89,
        );
      } else {
        lon -= (to[0] - from[0]) / r / rad;
        lat = clamp(lat + (to[1] - from[1]) / r / rad, 89);
      }
      target = null;
      dirty = true;
      last = performance.now();
    }
    function zoom(
      by,
      point = [canvas.clientWidth / 2, canvas.clientHeight / 2],
    ) {
      move(point, point, by);
    }
    function midpoint() {
      const [a, b] = Array.from(pointers.values());
      return b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : a;
    }
    controls.current = {
      zoom,
      reset: () => {
        target = [-9, 23, 1];
        last = performance.now();
      },
    };
    canvas.onwheel = (e) => {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.009 : 0.001)), [
        e.offsetX,
        e.offsetY,
      ]);
    };
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
      drag = pointers.size > 1;
      target = null;
    };
    canvas.onpointermove = (e) => {
      const old = pointers.get(e.pointerId);
      if (!old) {
        const hit = hits.find(
          (a) => Math.hypot(a.x - e.offsetX, a.y - e.offsetY) < 15,
        );
        canvas.title = hit
          ? hit.rows[0].city + " · " + hit.rows.length + " reports"
          : "Drag to rotate • Scroll to zoom";
        return;
      }
      const d = distance(),
        dx = e.offsetX - old[0],
        dy = e.offsetY - old[1];
      if (!drag && Math.abs(dx) + Math.abs(dy) < 3) return;
      drag = true;
      const before = midpoint();
      pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
      move(before, midpoint(), d ? distance() / d : 1);
    };
    canvas.onpointercancel = (e) => pointers.delete(e.pointerId);
    canvas.onpointerup = (e) => {
      pointers.delete(e.pointerId);
      if (drag) return;
      const hit = hits.find(
        (a) => Math.hypot(a.x - e.offsetX, a.y - e.offsetY) < 17,
      );
      if (hit) {
        const r = hit.rows[0];
        target = [r.lon, r.lat, Math.max(1.45, z)];
        latest.current.pick(hit.rows);
        return;
      }
      const xy = p.invert([e.offsetX, e.offsetY]);
      if (
        xy &&
        Math.hypot(
          e.offsetX - p.translate()[0],
          e.offsetY - p.translate()[1],
        ) <= p.scale()
      ) {
        const name = countries.features.find((f) => geoContains(f, xy))
          ?.properties.name;
        if (name)
          latest.current.country(
            name === "United States of America"
              ? "United States"
              : name === "Turkey"
                ? "Türkiye"
                : name,
          );
      }
    };
    const beacon = document.createElement("i");
    beacon.className = "beacon";
    canvas.after(beacon);
    const observer = new ResizeObserver(() => (dirty = true));
    observer.observe(canvas);
    function render(t) {
      frame = requestAnimationFrame(render);
      if (document.hidden || (!dirty && !target && t - prev < 32)) return;
      const dt = Math.min(60, t - prev);
      prev = t;
      const next = latest.current;
      if (next !== oldProps) {
        dirty = true;
        oldProps = next;
      }
      if (focus !== next.focus) {
        focus = next.focus;
        if (focus) target = [focus.lon, focus.lat, Math.max(z, 1.3)];
      }
      if (target) {
        const k = reduced ? 1 : 0.17,
          delta = ((((target[0] - lon) % 360) + 540) % 360) - 180;
        lon += delta * k;
        lat += (target[1] - lat) * k;
        z += (target[2] - z) * k;
        dirty = true;
        last = t;
        if (
          Math.abs(delta) +
            Math.abs(lat - target[1]) +
            Math.abs(z - target[2]) <
          0.02
        )
          target = null;
      } else if (
        spinning.current &&
        !focus &&
        z <= 1.05 &&
        !pointers.size &&
        t - last > 7000
      ) {
        lon += dt * 0.0018;
        dirty = true;
      }
      if (!dirty) return;
      dirty = false;
      const w = canvas.clientWidth,
        h = canvas.clientHeight,
        r = radius(),
        dpr = Math.min(devicePixelRatio, 1.75);
      if (!w || !h) return;
      if (
        canvas.width !== Math.round(w * dpr) ||
        canvas.height !== Math.round(h * dpr)
      ) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 1;
      p.translate([w / 2, h / 2])
        .scale(r)
        .rotate([-lon, -lat]);
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      if (gl) gl.draw(canvas.width, canvas.height, r * dpr, lon, lat);
      else {
        ctx.fillStyle = "#071b34";
        ctx.fill();
        paint(ctx, p);
      }
      const light = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, r);
      [
        [0, "#2f75bf16"],
        [0.76, "#00133333"],
        [0.96, "#137fe344"],
        [1, "#58caffaa"],
      ].forEach(([n, c]) => light.addColorStop(+n, String(c)));
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.fillStyle = light;
      ctx.fill();
      ctx.strokeStyle = "#7ed6ff";
      ctx.shadowColor = "#258bff";
      ctx.shadowBlur = 22;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.shadowBlur = 0;
      if (z > 2) {
        const [mx, my] = p([14.4, 35.9]);
        if (geoDistance([lon, lat], [14.4, 35.9]) < 88 * rad) {
          ctx.fillStyle = "#cfe5ff";
          ctx.font = "11px Inter";
          ctx.fillText("Malta", mx + 6, my + 4);
        }
      }
      hits = [];
      for (const row of next.rows) {
        if (
          Math.sin(lat * rad) * Math.sin(row.lat * rad) +
            Math.cos(lat * rad) *
              Math.cos(row.lat * rad) *
              Math.cos((lon - row.lon) * rad) <
          0.04
        )
          continue;
        const [x, y] = p([row.lon, row.lat]);
        const group = hits.find(
          (a) => Math.hypot(x - a.x, y - a.y) < (z < 1.4 ? 28 : 17),
        );
        if (group) group.rows.push(row);
        else hits.push({ x, y, rows: [row] });
      }
      beacon.hidden = !hits.length;
      if (hits.length)
        Object.assign(beacon.style, {
          left: hits[0].x + "px",
          top: hits[0].y + "px",
          color: next.color(hits[0].rows[0].severity),
        });
      for (const { x, y, rows } of hits) {
        const color = next.color(rows[0].severity);
        ctx.shadowBlur = 14;
        ctx.shadowColor = color;
        for (const [size, alpha] of [
          [15, 0.16],
          [10, 0.35],
          [5, 1],
        ]) {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x, y, size, 0, 7);
          ctx.fill();
        }
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#ffffffaa";
        ctx.stroke();
        ctx.fillStyle = "white";
        ctx.font = "bold 11px Inter";
        ctx.shadowColor = "black";
        ctx.shadowBlur = 4;
        if (rows.length > 1) ctx.fillText(String(rows.length), x + 8, y - 7);
        if (z > 1.5) {
          ctx.font = "11px Inter";
          ctx.fillText(z > 2.3 ? rows[0].city : rows[0].country, x + 9, y + 10);
        }
        ctx.shadowBlur = 0;
      }
    }
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      beacon.remove();
      gl?.dispose();
    };
  }, []);
  return (
    <div className="earth">
      <canvas ref={bg} />
      <canvas
        aria-label="Interactive headquarters globe. The feed lists all reports."
        ref={front}
      />
      <div className="tools">
        {[
          ["Zoom in", Plus, () => controls.current.zoom(1.25)],
          ["Zoom out", Minus, () => controls.current.zoom(0.8)],
          ["Reset camera", RotateCcw, () => controls.current.reset()],
          [
            spin ? "Disable rotation" : "Enable rotation",
            Orbit,
            () => toggle(!spin),
          ],
          ["Toggle fullscreen", props.full ? Minimize : Maximize, props.expand],
        ].map(([label, Icon, click]: any) => (
          <button
            key={label}
            title={label}
            aria-label={label}
            className={Icon === Orbit && spin ? "active" : ""}
            onClick={click}
          >
            <Icon />
          </button>
        ))}
      </div>
    </div>
  );
}
