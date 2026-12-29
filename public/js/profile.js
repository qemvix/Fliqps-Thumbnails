// Profile page: change display name and profile picture.
import { supabase, applyAuthNav, avatarUrl, currentMember, getProfile, PROVIDER_LABELS, ROLE_LABELS, RENDER_EVENTS } from "./client.js";

const MAX_BYTES = 2 * 1024 * 1024;
const MIN_SIDE = 128;
const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const $ = (id) => document.getElementById(id);

let current = null; // { session, profile }

function initials(name) {
  return (name || "?").trim().charAt(0).toUpperCase();
}

function paintAvatar(el, name, path) {
  el.replaceChildren();
  const url = avatarUrl(path);
  if (url) {
    const img = document.createElement("img");
    img.src = url;
    img.alt = "";
    el.appendChild(img);
  } else {
    el.textContent = initials(name);
  }
}

function render() {
  const { session, profile } = current;
  applyAuthNav(session);
  $("profile-gate").hidden = !!session;
  $("profile-body").hidden = !session;
  if (!session) return;

  const name = profile?.display_name || "Member";
  $("profile-title").textContent = name;
  $("profile-role").textContent = ROLE_LABELS[profile?.role] || "Member";
  $("profile-role").classList.toggle("staff", profile?.role === "owner" || profile?.role === "co_owner");
  paintAvatar($("profile-avatar"), name, profile?.avatar_path);
  $("pf-name").value = name;
  $("pf-email").textContent = session.user.email || "Not provided";
  $("pf-provider").textContent = PROVIDER_LABELS[session.user.app_metadata?.provider] || "Unknown";
}

function setStatus(message, isError = false) {
  const el = $("pf-status");
  el.textContent = message;
  el.style.color = isError ? "var(--accent)" : "";
}

// Reads the picture's width and height before it is uploaded.
function imageSize(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("unreadable"));
    };
    img.src = url;
  });
}

async function checkPicture(file) {
  if (!TYPES[file.type]) return "Choose a JPG, PNG or WebP picture.";
  if (file.size > MAX_BYTES) return "That picture is bigger than 2 MB. Choose a smaller one.";
  let size;
  try {
    size = await imageSize(file);
  } catch {
    return "That file could not be read as a picture.";
  }
  if (size.width < MIN_SIDE || size.height < MIN_SIDE) {
    return `The picture must be at least ${MIN_SIDE} × ${MIN_SIDE} pixels.`;
  }
  return null;
}

$("profile-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!current?.session) return;
  const userId = current.session.user.id;
  const name = $("pf-name").value.trim();
  const file = $("pf-file").files[0];

  if (!name || name.length > 40) {
    setStatus("Enter a display name of 1 to 40 characters.", true);
    return;
  }
  if (file) {
    const problem = await checkPicture(file);
    if (problem) {
      setStatus(problem, true);
      return;
    }
  }

  const save = $("pf-save");
  save.disabled = true;
  setStatus("Saving...");
  try {
    const update = { display_name: name };
    if (file) {
      const path = `${userId}/${Date.now()}.${TYPES[file.type]}`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      update.avatar_path = path;
    }
    const { error } = await supabase.from("profiles").update(update).eq("id", userId);
    if (error) throw error;
    $("pf-file").value = "";
    current.profile = await getProfile(userId);
    render();
    setStatus("Your changes are saved.");
  } catch (err) {
    console.error(err);
    setStatus("Your changes could not be saved. Please try again.", true);
  } finally {
    save.disabled = false;
  }
});

supabase.auth.onAuthStateChange(async (event) => {
  if (!RENDER_EVENTS.includes(event)) return;
  current = await currentMember();
  render();
});
