(() => {
  let editing = null;
  const form = $("#zForm");
  const f = form.elements;

  // Tạo phần tử bằng textContent để tên nhóm từ Zalo không chèn được HTML
  function el(tag, props = {}, ...children) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children);
    return e;
  }

  async function call(path, method = "GET", body) {
    const response = await api("/api/zalo" + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body && JSON.stringify(body)
    });
    const data = await readJson(response);
    if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
    return data;
  }

  function button(text, run) {
    const b = el("button", { type: "button", textContent: text });
    b.onclick = async () => {
      b.disabled = true;
      try { await run(); } catch (e) { showError(e.message); } finally { b.disabled = false; }
    };
    return b;
  }

  const fill = (id, rows, empty) =>
    $(id).replaceChildren(...(rows.length ? rows : [el("div", { className: "row", textContent: empty })]));

  window.loadZalo = async () => {
    let d;
    try { d = await call(""); }
    catch (e) { $("#zStatus").textContent = "Không tải được bot Zalo: " + e.message; return; }

    const on = d.groups.filter(g => g.enabled).length;
    $("#zStatus").textContent = d.configured
      ? `Đang bật gửi cho ${on} nhóm. Để thêm nhóm: mời bot vào nhóm rồi nhắn @tên-bot, sau đó bấm tải lại trang.`
      : "Chưa có ZALO_BOT_TOKEN trên Railway nên bot chưa gửi được.";

    fill("#zGroups", d.groups.map(g => {
      const name = el("input", { value: g.name, ariaLabel: "Tên nhóm" });
      name.onchange = () => call("/groups", "PATCH", { chatId: g.chatId, name: name.value }).catch(e => showError(e.message));
      return el("div", { className: "row" },
        name,
        el("span", { textContent: `${g.chatType === "GROUP" ? "Nhóm" : "Chat riêng"} · ${g.enabled ? "🟢 đang nhận tin" : "⚪ đang tắt"}` }),
        button(g.enabled ? "Tắt" : "Bật", async () => {
          await call("/groups", "PATCH", { chatId: g.chatId, enabled: !g.enabled });
          await loadZalo();
        }));
    }), "Chưa có nhóm nào.");

    fill("#zPosts", d.posts.map(p => el("div", { className: "row" },
      el("b", { textContent: p.title }),
      el("span", { textContent: `${p.startDate} → ${p.endDate} · ${p.times.join(", ") || "chưa đặt giờ"} · ${p.hasImage ? "có ảnh" : "không ảnh"} · ${p.active ? "🟢 tự động" : "⚪ tắt lịch"}` }),
      button("Sửa", () => edit(p)),
      button("Gửi ngay", async () => {
        if (!confirm(`Gửi "${p.title}" vào ${on} nhóm đang bật?`)) return;
        await call(`/posts/${p.id}/send`, "POST", {});
        await loadZalo();
        setTimeout(loadZalo, 8000);
      }),
      button("Xóa", async () => {
        if (!confirm(`Xóa bài "${p.title}"?`)) return;
        await call(`/posts/${p.id}`, "DELETE");
        if (editing === p.id) reset();
        await loadZalo();
      }))), "Chưa có bài nào.");

    const label = { sent: "✅ Đã gửi", failed: "❌ Lỗi", sending: "⏳ Đang gửi" };
    fill("#zSends", d.sends.map(s => el("div", { className: "row" },
      el("b", { textContent: label[s.status] || s.status }),
      el("span", { textContent: `${s.title} → ${s.group} · ${s.slot.startsWith("Gửi tay ") ? "Gửi tay " + new Date(s.slot.slice(8)).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : s.slot}${s.error ? " · " + s.error : ""}` }))), "Chưa gửi tin nào.");
  };

  function showPreview(src) {
    const img = $("#zPreview");
    if (img.src.startsWith("blob:")) URL.revokeObjectURL(img.src);
    img.classList.toggle("hidden", !src);
    if (src) img.src = src; else img.removeAttribute("src");
  }

  function reset() {
    editing = null;
    form.reset();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
    f.startDate.value = f.endDate.value = today;
    $("#zFormTitle").textContent = "Soạn bài khuyến mãi";
    $("#zCancel").classList.add("hidden");
    $("#zRemoveRow").classList.add("hidden");
    showPreview(null);
  }

  async function edit(p) {
    reset();
    editing = p.id;
    for (const k of ["title", "content", "layout", "startDate", "endDate"]) f[k].value = p[k];
    f.times.value = p.times.join(", ");
    f.active.checked = p.active;
    $("#zFormTitle").textContent = "Sửa bài: " + p.title;
    $("#zCancel").classList.remove("hidden");
    $("#zRemoveRow").classList.toggle("hidden", !p.hasImage);
    $("#zFormTitle").scrollIntoView({ behavior: "smooth" });
    if (p.hasImage) {
      const r = await api(`/api/zalo/posts/${p.id}/image`);
      if (r.ok && editing === p.id) showPreview(URL.createObjectURL(await r.blob()));
    }
  }

  // Thu nhỏ và đổi sang JPG để ảnh chụp điện thoại (kể cả HEIC trên iPhone) không vượt giới hạn
  async function toJpegBase64(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      try { await img.decode(); } catch { throw new Error("Không đọc được ảnh này. Hãy dùng ảnh JPG hoặc PNG."); }
      const scale = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = el("canvas", { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
      const g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.9).split(",")[1];
    } finally { URL.revokeObjectURL(url); }
  }

  f.image.onchange = () => { if (f.image.files[0]) showPreview(URL.createObjectURL(f.image.files[0])); };
  $("#zCancel").onclick = reset;

  form.onsubmit = async (event) => {
    event.preventDefault();
    const submit = event.submitter || form.querySelector("button");
    submit.disabled = true;
    try {
      const file = f.image.files[0];
      await call(editing ? `/posts/${editing}` : "/posts", editing ? "PUT" : "POST", {
        title: f.title.value,
        content: f.content.value,
        layout: f.layout.value,
        startDate: f.startDate.value,
        endDate: f.endDate.value,
        times: f.times.value.split(/[,;\s]+/).filter(Boolean).map(t => t.padStart(5, "0")),
        active: f.active.checked,
        removeImage: f.removeImage.checked,
        imageBase64: file ? await toJpegBase64(file) : undefined
      });
      reset();
      await loadZalo();
      alert("✅ Đã lưu bài.");
    } catch (e) { showError(e.message); }
    finally { submit.disabled = false; }
  };

  $("#zConnect").onclick = async (event) => {
    event.target.disabled = true;
    try {
      const r = await call("/connect", "POST", { origin: location.origin });
      alert(`✅ Đã kết nối ${r.name}.` + (r.canJoinGroups === false ? "\n⚠️ Zalo báo bot này chưa được phép vào nhóm. Kiểm tra cài đặt bot trên Zalo Bot Platform." : ""));
    } catch (e) { showError(e.message); }
    finally { event.target.disabled = false; }
  };

  reset();
})();
