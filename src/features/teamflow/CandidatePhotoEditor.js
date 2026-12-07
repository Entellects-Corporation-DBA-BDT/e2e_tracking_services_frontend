import { useEffect, useRef, useState } from "react";
import TeamflowModal from "./TeamflowModal";
export default function CandidatePhotoEditor({ busy, onClose, onSave, saveError }) {
  const canvas = useRef(null),
    image = useRef(null),
    [file, setFile] = useState(null),
    [ready, setReady] = useState(false),
    [fit, setFit] = useState("contain"),
    [zoom, setZoom] = useState(1),
    [x, setX] = useState(0),
    [y, setY] = useState(0),
    [error, setError] = useState("");
  useEffect(() => {
    if (!file) return;
    let active = true;
    const url = URL.createObjectURL(file),
      img = new Image();
    setReady(false);
    img.onload = () => {
      if (active) {
        image.current = img;
        setReady(true);
      }
    };
    img.onerror = () =>
      active && setError("This image could not be opened. Choose another JPG, PNG or WebP.");
    img.src = url;
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);
  useEffect(() => {
    if (!ready || !image.current || !canvas.current) return;
    const img = image.current,
      c = canvas.current.getContext("2d"),
      base = (fit === "contain" ? Math.min : Math.max)(640 / img.width, 640 / img.height),
      w = img.width * base * zoom,
      h = img.height * base * zoom;
    c.fillStyle = "#f4f7fb";
    c.fillRect(0, 0, 640, 640);
    c.drawImage(img, (640 - w) / 2 + x * 320, (640 - h) / 2 + y * 320, w, h);
  }, [ready, fit, zoom, x, y]);
  const select = (e) => {
    const next = e.target.files?.[0];
    if (!next) return;
    setError("");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(next.type) ||
      !next.size ||
      next.size > 5 * 1024 * 1024
    ) {
      setError("Choose a JPG, PNG or WebP up to 5 MB.");
      return;
    }
    setFile(next);
    setZoom(1);
    setX(0);
    setY(0);
    setFit("contain");
  };
  const submit = (e) => {
    e.preventDefault();
    if (!ready || busy) return;
    canvas.current.toBlob(
      (blob) => {
        if (blob) onSave(new File([blob], "candidate-portrait.jpg", { type: "image/jpeg" }));
        else setError("The portrait could not be prepared. Try another image.");
      },
      "image/jpeg",
      0.94
    );
  };
  return (
    <TeamflowModal title="Update profile portrait" busy={busy} onClose={onClose}>
      <form onSubmit={submit} className="tf-portrait-editor">
        <p>
          Preview your photo, then choose how it fits. The saved portrait will also appear on your
          ID card.
        </p>
        <div className="tf-portrait-preview">
          <canvas ref={canvas} width="640" height="640" aria-label="Profile photo preview" />
          {!ready && <span>Choose a photo to preview</span>}
        </div>
        <label>
          Choose profile photo
          <input
            type="file"
            aria-label="Choose profile photo"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={select}
          />
        </label>
        {ready && (
          <>
            <div className="tf-portrait-fit">
              <button
                type="button"
                aria-pressed={fit === "contain"}
                onClick={() => {
                  setFit("contain");
                  setZoom(1);
                  setX(0);
                  setY(0);
                }}
              >
                Fit whole photo
              </button>
              <button
                type="button"
                aria-pressed={fit === "cover"}
                onClick={() => {
                  setFit("cover");
                  setZoom(1);
                  setX(0);
                  setY(0);
                }}
              >
                Fill frame
              </button>
            </div>
            <label>
              Zoom
              <input
                type="range"
                min="1"
                max="3"
                step=".05"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
              />
            </label>
            <label>
              Horizontal position
              <input
                type="range"
                min="-1"
                max="1"
                step=".02"
                value={x}
                onChange={(e) => setX(Number(e.target.value))}
              />
            </label>
            <label>
              Vertical position
              <input
                type="range"
                min="-1"
                max="1"
                step=".02"
                value={y}
                onChange={(e) => setY(Number(e.target.value))}
              />
            </label>
          </>
        )}
        {(error || saveError) && (
          <p role="alert" className="tf-error">
            {error || saveError}
          </p>
        )}
        <footer className="tf-modal-footer">
          <button type="button" className="tf-secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button disabled={!ready || busy}>{busy ? "Saving…" : "Save photo"}</button>
        </footer>
      </form>
    </TeamflowModal>
  );
}
