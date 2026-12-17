import { api } from "../api";

const MB = 1024 * 1024;

// Same rules as the server (server/src/services/mediaService.js)
export const UPLOAD_RULES = {
  "post-image": {
    accept: "image/jpeg,image/png,image/gif,image/webp",
    maxBytes: 10 * MB,
    label: "Images up to 10 MB",
  },
  "post-video": {
    accept: "video/mp4,video/quicktime,video/webm",
    maxBytes: 100 * MB,
    label: "Video up to 100 MB",
  },
  avatar: {
    accept: "image/jpeg,image/png,image/gif,image/webp",
    maxBytes: 10 * MB,
    label: "Image up to 10 MB",
  },
  banner: {
    accept: "image/jpeg,image/png,image/gif,image/webp",
    maxBytes: 10 * MB,
    label: "Image up to 10 MB",
  },
};

// Returns an error message, or '' if the file is fine
export function checkFile(file, kind) {
  const rule = UPLOAD_RULES[kind];
  if (!rule.accept.split(",").includes(file.type))
    return `${file.name}: this file type isn't allowed`;
  if (file.size > rule.maxBytes)
    return `${file.name}: too big (max ${rule.maxBytes / MB} MB)`;
  return "";
}

// Uploads one file straight to Cloudinary.
// 1. our server signs the upload (the secret stays on the server)
// 2. the browser sends the file to Cloudinary, reporting progress (0-100)
// Resolves to { url, publicId, width, height, kind }.
export async function uploadToCloudinary(file, kind, onProgress) {
  const problem = checkFile(file, kind);
  if (problem) throw new Error(problem);

  const sig = await api("/uploads/signature", {
    method: "POST",
    body: { kind },
  });

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sig.apiKey);
  form.append("timestamp", sig.timestamp);
  form.append("folder", sig.folder);
  form.append("allowed_formats", sig.allowedFormats);
  form.append("signature", sig.signature);

  // XMLHttpRequest instead of fetch: fetch can't report upload progress
  const result = await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", sig.uploadUrl);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable)
        onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.error?.message || "Upload failed"));
    };
    xhr.onerror = () =>
      reject(new Error("Upload failed: check your connection"));
    xhr.send(form);
  });

  return {
    url: result.secure_url,
    publicId: result.public_id,
    width: result.width,
    height: result.height,
    kind: sig.resourceType,
  };
}
