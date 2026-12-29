// Replaces the editable text on the home page with anything the owner has saved.
// Empty saved text means the wording written into the page is shown.
import { supabase } from "./client.js";

async function applySavedText() {
  const { data, error } = await supabase.from("site_content").select("key, value");
  if (error || !data) return;
  data.forEach((row) => {
    if (!row.value) return;
    document.querySelectorAll(`[data-content="${row.key}"]`).forEach((el) => {
      el.textContent = row.value;
    });
  });
}

applySavedText();
