// Users directory: signed-in members only.
import { supabase, applyAuthNav, avatarUrl, currentMember, ROLE_LABELS, RENDER_EVENTS } from "./client.js";

const $ = (id) => document.getElementById(id);
let members = [];

function initials(name) {
  return (name || "?").trim().charAt(0).toUpperCase();
}

function card(member) {
  const li = document.createElement("li");
  li.className = "member-card";

  const avatar = document.createElement("span");
  avatar.className = "avatar-sm";
  const url = avatarUrl(member.avatar_path);
  if (url) {
    const img = document.createElement("img");
    img.src = url;
    img.alt = "";
    img.loading = "lazy";
    avatar.appendChild(img);
  } else {
    avatar.textContent = initials(member.display_name);
  }

  const text = document.createElement("div");
  const name = document.createElement("strong");
  name.textContent = member.display_name || "Member";
  const role = document.createElement("span");
  role.className = "role-tag" + (member.role !== "member" ? " staff" : "");
  role.textContent = ROLE_LABELS[member.role] || "Member";
  text.append(name, role);

  li.append(avatar, text);
  return li;
}

function draw() {
  const query = $("user-search").value.trim().toLowerCase();
  const shown = members.filter((m) => (m.display_name || "").toLowerCase().includes(query));
  const grid = $("member-grid");
  grid.replaceChildren(...shown.map(card));
  $("users-status").textContent = shown.length
    ? `${shown.length} ${shown.length === 1 ? "member" : "members"}`
    : "No members match that name.";
}

async function loadMembers() {
  $("users-status").textContent = "Loading members...";
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_path, role")
    .order("display_name", { ascending: true });
  if (error) {
    $("users-status").textContent = "The member list could not be loaded. Please try again later.";
    return;
  }
  members = data || [];
  draw();
}

$("user-search").addEventListener("input", draw);

let loaded = false;
supabase.auth.onAuthStateChange(async (event) => {
  if (!RENDER_EVENTS.includes(event)) return;
  const { session } = await currentMember();
  applyAuthNav(session);
  $("users-gate").hidden = !!session;
  $("users-body").hidden = !session;
  if (session && !loaded) {
    loaded = true;
    loadMembers();
  }
});
