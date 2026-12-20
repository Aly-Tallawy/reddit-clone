import { useState } from "react";
import "../styles/posts.css";

// Shows a post's media: one video with controls, or images one at a time with arrows.
export default function MediaGallery({ media = [], full = false }) {
  const [index, setIndex] = useState(0);
  if (media.length === 0) return null;

  if (media[0].kind === "video") {
    return (
      <div className={`post-media${full ? " post-media-full" : ""}`}>
        <video src={media[0].url} controls preload="metadata" playsInline />
      </div>
    );
  }

  const count = media.length;
  const go = (step) => (e) => {
    e.stopPropagation(); // don't also open the post
    setIndex((i) => (i + step + count) % count);
  };
  const image = media[index];

  return (
    <div className={`post-media${full ? " post-media-full" : ""}`}>
      {full && <img className="detail-backdrop" src={image.url} alt="" loading="lazy" />}
      <img
        src={image.url}
        alt={`Image ${index + 1} of ${count}`}
        loading="lazy"
      />
      {count > 1 && (
        <>
          <button
            type="button"
            className="post-media-nav prev"
            onClick={go(-1)}
            aria-label="Previous image"
          >
            ‹
          </button>
          <button
            type="button"
            className="post-media-nav next"
            onClick={go(1)}
            aria-label="Next image"
          >
            ›
          </button>
          <span className="post-media-count">
            {index + 1}/{count}
          </span>
        </>
      )}
    </div>
  );
}
