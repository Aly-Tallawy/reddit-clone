const { cloudinary } = require("../config/cloudinary");

const ROOT_FOLDER = "reddit-clone";
const MB = 1024 * 1024;
const IMAGE_FORMATS = ["jpg", "jpeg", "png", "gif", "webp"];
const VIDEO_FORMATS = ["mp4", "mov", "webm"];

// What each kind of upload may contain (limits match Cloudinary's free plan)
const UPLOAD_KINDS = {
  "post-image": {
    folder: `${ROOT_FOLDER}/posts`,
    resourceType: "image",
    maxBytes: 10 * MB,
    formats: IMAGE_FORMATS,
  },
  "post-video": {
    folder: `${ROOT_FOLDER}/posts`,
    resourceType: "video",
    maxBytes: 100 * MB,
    formats: VIDEO_FORMATS,
  },
  avatar: {
    folder: `${ROOT_FOLDER}/avatars`,
    resourceType: "image",
    maxBytes: 10 * MB,
    formats: IMAGE_FORMATS,
  },
  banner: {
    folder: `${ROOT_FOLDER}/banners`,
    resourceType: "image",
    maxBytes: 10 * MB,
    formats: IMAGE_FORMATS,
  },
  // Community logo and banner (Member 2): any image format, so no "formats" list.
  "community-icon": {
    folder: `${ROOT_FOLDER}/communities`,
    resourceType: "image",
    maxBytes: 10 * MB,
  },
  "community-banner": {
    folder: `${ROOT_FOLDER}/communities`,
    resourceType: "image",
    maxBytes: 10 * MB,
  },
};

const MAX_POST_IMAGES = 10;

// Permission for ONE upload straight from the browser to Cloudinary.
// Only these exact parameters are allowed, because they are part of the signature.
const signUpload = (kind) => {
  const rule = UPLOAD_KINDS[kind];
  const params = {
    timestamp: Math.floor(Date.now() / 1000),
    folder: rule.folder,
  };
  // Without a list, Cloudinary accepts any format of that resource type.
  if (rule.formats) params.allowed_formats = rule.formats.join(",");
  const signature = cloudinary.utils.api_sign_request(
    params,
    process.env.CLOUDINARY_API_SECRET,
  );
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${rule.resourceType}/upload`,
    apiKey: process.env.CLOUDINARY_API_KEY,
    timestamp: params.timestamp,
    folder: params.folder,
    allowedFormats: params.allowed_formats,
    signature,
    resourceType: rule.resourceType,
    maxBytes: rule.maxBytes,
  };
};

// True only for a file that was uploaded to OUR Cloudinary account, in the right folder.
// Stops anyone from saving a post that points at someone else's files.
const isOurMedia = (item, resourceType, folder) => {
  if (
    !item ||
    typeof item.url !== "string" ||
    typeof item.publicId !== "string"
  )
    return false;
  const prefix = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/${resourceType}/upload/`;
  return (
    item.url.startsWith(prefix) &&
    item.publicId.startsWith(`${folder}/`) &&
    item.url.includes(item.publicId)
  );
};

// Checks the media sent with a new post: 1-10 images, or exactly 1 video.
// Returns { media } with only the fields we store, or { error }.
const cleanPostMedia = (media) => {
  if (!Array.isArray(media) || media.length === 0) {
    return { error: "Add at least one image or a video" };
  }
  const kinds = new Set(media.map((m) => m?.kind));
  if (kinds.size !== 1 || !["image", "video"].includes([...kinds][0])) {
    return { error: "A post can have images or one video, not both" };
  }
  const kind = [...kinds][0];
  if (kind === "video" && media.length > 1)
    return { error: "A post can have only one video" };
  if (kind === "image" && media.length > MAX_POST_IMAGES) {
    return { error: `A post can have at most ${MAX_POST_IMAGES} images` };
  }
  const folder = UPLOAD_KINDS[`post-${kind}`].folder;
  if (!media.every((m) => isOurMedia(m, kind, folder))) {
    return { error: "Media must be uploaded through this site" };
  }

  return {
    media: media.map((m) => ({
      kind,
      url: m.url,
      publicId: m.publicId,
      width: Number(m.width) || undefined,
      height: Number(m.height) || undefined,
    })),
  };
};

// Best effort: a failed clean-up must never break deleting a post.
const destroyMedia = async (media = []) => {
  await Promise.allSettled(
    media.map((m) =>
      cloudinary.uploader.destroy(m.publicId, {
        resource_type: m.kind === "video" ? "video" : "image",
      }),
    ),
  );
};

module.exports = {
  UPLOAD_KINDS,
  MAX_POST_IMAGES,
  signUpload,
  isOurMedia,
  cleanPostMedia,
  destroyMedia,
};