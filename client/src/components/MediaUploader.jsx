import { useEffect, useRef, useState } from "react";
import { checkFile, uploadToCloudinary, UPLOAD_RULES } from "../utils/upload";
import "../styles/posts.css";

const MAX_IMAGES = 10;
const ACCEPT = `${UPLOAD_RULES["post-image"].accept},${UPLOAD_RULES["post-video"].accept}`;

let nextId = 0;

// "Images & Video" box on the Create Post page.
// Files upload to Cloudinary as soon as they are picked, so posting is instant.
// items: [{ id, previewUrl, kind, progress, status: 'uploading'|'done'|'error', error, result }]
// onChange must accept an updater function, like a React setState (e.g. setMediaItems).
export default function MediaUploader({ items, onChange }) {
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState("");
  const inputRef = useRef(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  // Free the local previews when the page closes
  useEffect(
    () => () =>
      itemsRef.current.forEach((i) => URL.revokeObjectURL(i.previewUrl)),
    [],
  );

  // Always change the LATEST list (several uploads report progress at the same time,
  // so working on an old copy would undo another file's progress)
  const update = (id, patch) =>
    onChange((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const addFiles = (fileList) => {
    setNotice("");
    const files = [...fileList];
    if (files.length === 0) return;

    const current = itemsRef.current;
    const hasVideo = current.some((i) => i.kind === "video");
    const picked = files.map((file) => ({
      file,
      kind: file.type.startsWith("video/") ? "video" : "image",
    }));
    const videos = picked.filter((p) => p.kind === "video");

    // Same rules as the server: 1-10 images, or exactly one video
    if (hasVideo || (videos.length && (current.length || picked.length > 1))) {
      setNotice("A post can have images or one video, not both");
      return;
    }
    const room = MAX_IMAGES - current.length;
    if (picked.length > room)
      setNotice(`Only ${MAX_IMAGES} images per post: extra files were skipped`);

    const added = [];
    for (const { file, kind } of picked.slice(0, Math.max(room, 0))) {
      const problem = checkFile(file, `post-${kind}`);
      if (problem) {
        setNotice(problem);
        continue;
      }
      added.push({
        id: ++nextId,
        file,
        kind,
        previewUrl: URL.createObjectURL(file),
        progress: 0,
        status: "uploading",
      });
    }
    if (added.length === 0) return;
    onChange((list) => [...list, ...added]);

    for (const item of added) {
      uploadToCloudinary(item.file, `post-${item.kind}`, (progress) =>
        update(item.id, { progress }),
      )
        .then((result) =>
          update(item.id, { status: "done", progress: 100, result }),
        )
        .catch((err) =>
          update(item.id, { status: "error", error: err.message }),
        );
    }
  };

  const remove = (id) => {
    const item = itemsRef.current.find((i) => i.id === id);
    if (item) URL.revokeObjectURL(item.previewUrl);
    onChange((list) => list.filter((i) => i.id !== id));
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  };

  const canAddMore =
    !items.some((i) => i.kind === "video") && items.length < MAX_IMAGES;

  return (
    <div className="media-uploader">
      {canAddMore && (
        <div
          className={`media-drop${dragging ? " dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <span>Drag and drop images or a video, or</span>
          <button
            type="button"
            className="post-btn post-btn-secondary"
            onClick={() => inputRef.current?.click()}
          >
            Upload
          </button>
          <small className="muted">
            Up to 10 images (10 MB each) or 1 video (100 MB)
          </small>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
            aria-label="Choose images or a video"
          />
        </div>
      )}

      {items.length > 0 && (
        <ul className="media-previews">
          {items.map((i) => (
            <li key={i.id} className={`media-preview ${i.status}`}>
              {i.kind === "video" ? (
                <video src={i.previewUrl} muted />
              ) : (
                <img src={i.previewUrl} alt="" />
              )}
              {i.status === "uploading" && (
                <div
                  className="media-progress"
                  aria-label={`Uploading ${i.progress}%`}
                >
                  <div style={{ width: `${i.progress}%` }} />
                </div>
              )}
              {i.status === "error" && (
                <span className="media-failed" title={i.error}>
                  Failed
                </span>
              )}
              <button
                type="button"
                className="media-remove"
                onClick={() => remove(i.id)}
                aria-label="Remove file"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      {notice && <p className="post-error">{notice}</p>}
      {items.some((i) => i.status === "error") && (
        <p className="post-error">
          Some files failed to upload: remove them and try again.
        </p>
      )}
    </div>
  );
}
