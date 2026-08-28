(function () {
  const mainSelector = "#appMain";

  function getDoc(html) {
    return new DOMParser().parseFromString(html, "text/html");
  }

  function swapMain(doc) {
    const newMain = doc.querySelector(mainSelector);
    const oldMain = document.querySelector(mainSelector);
    if (!newMain || !oldMain) return false;
    document.title = doc.title;
    oldMain.replaceWith(newMain);
    return true;
  }

  function updateActiveNav(pathname) {
    document.querySelectorAll(".sf-route-link").forEach((link) => {
      const linkPath = (link.getAttribute("data-route") || link.getAttribute("href") || "").split("#")[0] || "/";
      link.classList.toggle("sf-active", linkPath === pathname);
    });
  }

  function scrollForUrl(url) {
    const hash = url.includes("#") ? url.split("#")[1] : null;
    if (hash) {
      setTimeout(() => {
        const el = document.getElementById(hash);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    }
  }

  function navigate(url, { push = true } = {}) {
    fetch(url, { headers: { "X-Requested-With": "fetch" } })
      .then((res) => res.text())
      .then((html) => {
        const doc = getDoc(html);
        const ok = swapMain(doc);
        if (!ok) {
          window.location.href = url; 
          return;
        }
        if (push) history.pushState({ url }, "", url);
        updateActiveNav(url.split("#")[0].split("?")[0] || "/");
        scrollForUrl(url);
        if (window.SF && window.SF.initPage) window.SF.initPage();
      })
      .catch(() => {
        window.location.href = url; 
      });
  }

  window.SF = window.SF || {};
  window.SF.routerSubmit = function (form) {
    
    const formData = new FormData(form);
    const urlEncoded = new URLSearchParams();
    for (const [key, value] of formData.entries()) {
      urlEncoded.append(key, value);
    }

    fetch(form.action, { method: form.method || "POST", body: urlEncoded })
      .then((res) => res.text().then((html) => ({ res, html })))
      .then(({ res, html }) => {
        const doc = getDoc(html);
        const ok = swapMain(doc);
        if (!ok) {
          form.submit(); 
          return;
        }
        const newMain = document.querySelector(mainSelector);
        const page = newMain ? newMain.getAttribute("data-page") : "";

        history.pushState({ url: "/" }, "", "/");
        updateActiveNav("/");
        window.scrollTo({ top: 0, behavior: "smooth" });

        if (window.SF.initPage) window.SF.initPage();

        if (page === "success") {
          window.SF.showToast("Registration successful — welcome aboard!");
        } else if (res.status >= 400) {
          window.SF.showToast("Please fix the highlighted fields.", "error");
        }
      })
      .catch(() => form.submit());
  };

  document.addEventListener("click", function (e) {
    const link = e.target.closest("a");
    if (!link) return;
    if (link.target === "_blank" || link.hasAttribute("download") || link.dataset.noRoute) return;

    let url;
    try {
      url = new URL(link.href, window.location.origin);
    } catch {
      return;
    }
    if (url.origin !== window.location.origin) return;

    const targetPath = url.pathname;
    const currentPath = window.location.pathname;

    if (targetPath === currentPath && url.hash) {
      e.preventDefault();
      history.pushState({ url: url.pathname + url.hash }, "", url.pathname + url.hash);
      scrollForUrl(url.hash);
      return;
    }

    e.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  });

  window.addEventListener("popstate", () => {
    navigate(window.location.pathname + window.location.search + window.location.hash, { push: false });
  });

  document.addEventListener("DOMContentLoaded", () => {
    updateActiveNav(window.location.pathname);
  });
})();
