// Нижняя навигация на телефоне: 3 основных раздела + «Ещё» (Расчёт РФ, Шкала, Справочник, Новый срез).
(() => {
  const tabs = document.getElementById("tabs");
  if (!tabs) return;
  const rest = [...tabs.querySelectorAll("a[data-tab]")].slice(3);
  const more = document.createElement("button");
  more.type = "button"; more.className = "tab-more"; more.textContent = "Ещё";
  more.setAttribute("aria-haspopup", "true"); more.setAttribute("aria-expanded", "false");
  const sheet = document.createElement("div");
  sheet.className = "more-sheet"; sheet.hidden = true;
  sheet.innerHTML = rest.map((a) => `<a href="${a.getAttribute("href")}" data-tab="${a.dataset.tab}">${a.textContent}</a>`).join("");
  tabs.appendChild(more); document.body.appendChild(sheet);
  const close = () => { sheet.hidden = true; more.setAttribute("aria-expanded", "false"); };
  const sync = () => {
    const cur = (location.hash || "#/release").slice(2).split(/[/?]/)[0];
    const inMore = rest.some((a) => a.dataset.tab === cur);
    more.classList.toggle("active", inMore);
    sheet.querySelectorAll("a").forEach((a) => a.classList.toggle("active", a.dataset.tab === cur));
  };
  more.addEventListener("click", (e) => { e.stopPropagation(); sheet.hidden = !sheet.hidden; more.setAttribute("aria-expanded", String(!sheet.hidden)); });
  sheet.addEventListener("click", close);
  document.addEventListener("click", (e) => { if (!sheet.contains(e.target)) close(); });
  window.addEventListener("hashchange", () => { close(); sync(); });
  sync();
})();
