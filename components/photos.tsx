"use client";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { addPhoto } from "@/app/actions";
import { prettyDate } from "@/lib/dates";

export type Shot = { id: string; date: string; pose: string; shared: boolean };
const POSES = ["front", "side", "back"] as const;

async function shrink(source: CanvasImageSource, w: number, h: number): Promise<Blob> {
  const k = Math.min(1, 1600 / Math.max(w, h)), c = document.createElement("canvas");
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d")!.drawImage(source, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no image"))), "image/jpeg", 0.85));
}
export function TakePhoto({ shots }: { shots: Shot[] }) {
  const [pose, setPose] = useState<string>("front");
  const [live, setLive] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [count, setCount] = useState(0);
  const [problem, setProblem] = useState("");
  const [state, run, pending] = useActionState(addPhoto, null);
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null);
  const last = shots.find((s) => s.pose === pose);
  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setLive(false); setCount(0); };
  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);
  useEffect(() => { if (live && video.current) { video.current.srcObject = stream.current; } }, [live]);
  useEffect(() => { if (state?.ok) setBlob(null); }, [state]);
  useEffect(() => {
    if (!blob) return setPreview(null);
    const u = URL.createObjectURL(blob); setPreview(u); return () => URL.revokeObjectURL(u);
  }, [blob]);
  const open = async (side: "environment" | "user" = facing) => {
    setProblem(""); stop(); setFacing(side);
    try { stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: side, width: { ideal: 1440 }, height: { ideal: 1920 } } }); setBlob(null); setLive(true); }
    catch { setProblem("The camera isn't available. Allow camera access, or choose a photo instead."); }
  };
  const snap = async () => { const v = video.current; if (!v?.videoWidth) return; setBlob(await shrink(v, v.videoWidth, v.videoHeight)); stop(); };
  useEffect(() => {
    if (!count) return;
    const t = setTimeout(() => { if (count === 1) void snap(); setCount(count - 1); }, 1000);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  const choose = async (f?: File) => {
    if (!f) return;
    setProblem(""); stop();
    try { const img = await createImageBitmap(f); setBlob(await shrink(img, img.width, img.height)); img.close(); } catch { setProblem("That file isn't a photo we can read."); }
  };
  return (
    <form className="gap" onSubmit={(e) => { e.preventDefault(); if (!blob) return; const d = new FormData(e.currentTarget); d.set("photo", new File([blob], "photo.jpg", { type: "image/jpeg" })); startTransition(() => run(d)); }}>
      <label>Pose<select name="pose" value={pose} onChange={(e) => setPose(e.target.value)}>{POSES.map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select></label>
      {(live || preview) && <div className="camera">
        {live && <video ref={video} autoPlay playsInline muted />}
        {live && last && <img className="ghost" src={`/photos/${last.id}`} alt="" />}
        {preview && <img src={preview} alt="The photo you're about to save" />}
      </div>}
      {live && last && <p className="small muted">Line yourself up with the faint photo from {prettyDate(last.date)}.</p>}
      {live ? <><button type="button" onClick={snap}>Take photo</button><div className="pair"><button type="button" className="quiet" disabled={count > 0} onClick={() => setCount(10)}>{count ? `${count}…` : "10-second timer"}</button><button type="button" className="quiet" onClick={() => open(facing === "user" ? "environment" : "user")}>Flip camera</button></div></> : <div className="pair">
        <button type="button" className="quiet" onClick={() => open()}>{blob ? "Retake" : "Open camera"}</button>
        <label className="button quiet" style={{ position: "relative", display: "inline-flex", fontSize: 16 }}>Choose photo<input type="file" accept="image/*" style={{ position: "absolute", inset: 0, height: "100%", opacity: 0 }} onChange={(e) => choose(e.target.files?.[0])} /></label>
      </div>}
      <label className="check"><input type="checkbox" name="shared" />Share this one with my group</label>
      {blob && <button disabled={pending}>{pending ? "Saving…" : "Save photo"}</button>}
      <div role="status">{(problem || state?.error) && <p className="note error">{problem || state?.error}</p>}{!problem && state?.ok && <p className="note">{state.ok}</p>}</div>
    </form>
  );
}
export function Compare({ shots }: { shots: Shot[] }) {
  const poses = POSES.filter((p) => shots.filter((s) => s.pose === p).length > 1);
  const [pose, setPose] = useState<string>(poses[0]);
  const [cut, setCut] = useState(50);
  const set = shots.filter((s) => s.pose === pose), after = set[0], before = set[set.length - 1];
  return (
    <div className="gap">
      {poses.length > 1 && <label>Pose<select value={pose} onChange={(e) => setPose(e.target.value)}>{poses.map((p) => <option key={p}>{p}</option>)}</select></label>}
      <div className="compare">
        <img src={`/photos/${after.id}`} alt={`${pose}, ${prettyDate(after.date)}`} />
        <img src={`/photos/${before.id}`} alt={`${pose}, ${prettyDate(before.date)}`} style={{ clipPath: `inset(0 ${100 - cut}% 0 0)` }} />
        <div className="line" style={{ left: `${cut}%` }} />
      </div>
      <div className="row small"><span>{prettyDate(before.date)}</span><span>{prettyDate(after.date)}</span></div>
      <input type="range" min="0" max="100" value={cut} onChange={(e) => setCut(+e.target.value)} aria-label="Slide between before and after" />
    </div>
  );
}
