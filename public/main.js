window.SF = window.SF || {};

(function () {

  function debounce(fn, delay) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function showToast(message, type = "success") {
    const host = document.getElementById("toastHost");
    if (!host) return;
    const toast = document.createElement("div");
    toast.className = "sf-toast" + (type === "error" ? " sf-toast-error" : "");
    toast.textContent = message;
    host.appendChild(toast);
    setTimeout(() => {
      toast.classList.add("sf-toast-out");
      toast.addEventListener("animationend", () => toast.remove());
    }, 3200);
  }
  window.SF.showToast = showToast;

  function initReveal() {
    const revealEls = document.querySelectorAll("[data-reveal]:not(.sf-in-view)");
    if (!revealEls.length) return;

    if (!("IntersectionObserver" in window)) {
      revealEls.forEach((el) => el.classList.add("sf-in-view"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const delay = entry.target.getAttribute("data-reveal-delay") || 0;
            setTimeout(() => entry.target.classList.add("sf-in-view"), Number(delay));
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );
    revealEls.forEach((el) => observer.observe(el));
  }

  function initCounters() {
    document.querySelectorAll("[data-count]").forEach((el) => {
      const target = parseInt(el.getAttribute("data-count"), 10) || 0;
      const duration = 900;
      const start = performance.now();

      function tick(now) {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(eased * target);
        if (progress < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  function initTerminal() {
    const terminalOutput = document.getElementById("terminalOutput");
    if (!terminalOutput || terminalOutput.dataset.running) return;
    terminalOutput.dataset.running = "true";

    const script = [
      "$ curl -X POST /register \\\n    -d \"username=ab&email=bad&password=123\"\n",
      "\n< 400 Bad Request\n",
      "{\n  \"username\": \"must be 3-20 characters\",\n  \"email\": \"invalid format\",\n  \"password\": \"too weak\"\n}\n\n",
      "$ curl -X POST /register \\\n    -d \"username=akash_dev&email=akash@mail.com\\\n    &password=Str0ng!Pass&age=22&terms=on\"\n",
      "\n< 201 Created\n",
      "{\n  \"status\": \"validated\",\n  \"stored\": true,\n  \"layer\": \"client + server\"\n}",
    ];

    let lineIndex = 0, charIndex = 0, buffer = "";

    function typeNext() {
      if (!document.body.contains(terminalOutput)) return; 
      if (lineIndex >= script.length) {
        setTimeout(() => {
          if (!document.body.contains(terminalOutput)) return;
          buffer = "";
          terminalOutput.textContent = "";
          lineIndex = 0;
          charIndex = 0;
          typeNext();
        }, 2200);
        return;
      }
      const currentLine = script[lineIndex];
      if (charIndex < currentLine.length) {
        buffer += currentLine[charIndex];
        terminalOutput.textContent = buffer;
        charIndex++;
        setTimeout(typeNext, 14);
      } else {
        lineIndex++;
        charIndex = 0;
        setTimeout(typeNext, 260);
      }
    }
    typeNext();
  }

  function initRegisterForm() {
    const form = document.getElementById("registerForm");
    if (!form) return;

    function scorePassword(v) {
      let score = 0;
      if (v.length >= 8) score++;
      if (v.length >= 12) score++;
      if (/[A-Z]/.test(v) && /[a-z]/.test(v)) score++;
      if (/[0-9]/.test(v)) score++;
      if (/[^A-Za-z0-9]/.test(v)) score++;
      return score;
    }

    const fields = {
      username: {
        el: document.getElementById("username"),
        errorEl: document.getElementById("username-error"),
        validate: (v) => {
          if (v.trim().length < 3 || v.trim().length > 20) return "Username must be between 3 and 20 characters.";
          if (!/^[a-zA-Z0-9_]+$/.test(v.trim())) return "Only letters, numbers, and underscores allowed.";
          return "";
        },
      },
      email: {
        el: document.getElementById("email"),
        errorEl: document.getElementById("email-error"),
        validate: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? "" : "Please enter a valid email address."),
      },
      password: {
        el: document.getElementById("password"),
        errorEl: document.getElementById("password-error"),
        validate: (v) => {
          if (v.length < 8) return "Password must be at least 8 characters.";
          if (scorePassword(v) < 3) return "Too weak — mix uppercase, lowercase, numbers, and a symbol.";
          return "";
        },
      },
      confirmPassword: {
        el: document.getElementById("confirmPassword"),
        errorEl: document.getElementById("confirmPassword-error"),
        validate: (v) => (v === document.getElementById("password").value ? "" : "Passwords do not match."),
      },
      age: {
        el: document.getElementById("age"),
        errorEl: document.getElementById("age-error"),
        validate: (v) => {
          const n = Number(v);
          return !v || isNaN(n) || n < 13 || n > 120 ? "Age must be between 13 and 120." : "";
        },
      },
      phone: {
        el: document.getElementById("phone"),
        errorEl: document.getElementById("phone-error"),
        validate: (v) => (!v.trim() || /^[0-9+\-\s()]{7,15}$/.test(v.trim()) ? "" : "Enter a valid phone number or leave blank."),
      },
      bio: {
        el: document.getElementById("bio"),
        errorEl: document.getElementById("bio-error"),
        validate: (v) => (v.length > 200 ? "Bio must be 200 characters or fewer." : ""),
      },
      terms: {
        el: document.getElementById("terms"),
        errorEl: document.getElementById("terms-error"),
        validate: (checked) => (checked ? "" : "You must accept the Terms & Conditions."),
      },
    };

    const requiredFields = ["username", "email", "password", "confirmPassword", "age", "terms"];

    function updateProgress() {
      const fill = document.getElementById("progressFill");
      const label = document.getElementById("progressPercent");
      if (!fill || !label) return;
      let validCount = 0;
      requiredFields.forEach((name) => {
        const { el, validate } = fields[name];
        if (!el) return;
        const value = el.type === "checkbox" ? el.checked : el.value;
        if (!validate(value)) validCount++;
      });
      const percent = Math.round((validCount / requiredFields.length) * 100);
      fill.style.width = percent + "%";
      label.textContent = percent + "%";
    }

    Object.keys(fields).forEach((name) => {
      const { el, errorEl, validate } = fields[name];
      if (!el) return;
      const eventType = el.type === "checkbox" ? "change" : "input";
      el.addEventListener(eventType, () => {
        const value = el.type === "checkbox" ? el.checked : el.value;
        const message = validate(value);
        errorEl.textContent = message;
        el.classList.toggle("is-invalid", Boolean(message));
        updateProgress();
      });
    });
    updateProgress();

    const password = document.getElementById("password");
    const strengthBar = document.getElementById("password-strength-bar");
    const checklist = document.getElementById("passwordChecklist");
    if (password && strengthBar && checklist) {
      password.addEventListener("input", () => {
        const v = password.value;
        const rules = {
          length: v.length >= 8,
          case: /[A-Z]/.test(v) && /[a-z]/.test(v),
          number: /[0-9]/.test(v),
          symbol: /[^A-Za-z0-9]/.test(v),
        };
        checklist.querySelectorAll(".sf-check-chip").forEach((chip) => {
          chip.classList.toggle("sf-met", Boolean(rules[chip.dataset.rule]));
        });
        const score = scorePassword(v);
        const percent = (score / 5) * 100;
        strengthBar.style.width = percent + "%";
        strengthBar.style.background =
          score <= 1 ? "#f87171" : score === 2 ? "#f59e0b" : score === 3 ? "#eab308" : "#34d399";

        const confirmEl = document.getElementById("confirmPassword");
        if (confirmEl && confirmEl.value) confirmEl.dispatchEvent(new Event("input"));
      });
    }

    const confirmPassword = document.getElementById("confirmPassword");
    const matchIcon = document.getElementById("confirmPasswordIcon");
    if (confirmPassword && matchIcon) {
      confirmPassword.addEventListener("input", () => {
        if (!confirmPassword.value) {
          matchIcon.textContent = "";
          matchIcon.className = "sf-match-icon";
          return;
        }
        const isMatch = confirmPassword.value === password.value;
        matchIcon.textContent = isMatch ? "✓" : "✗";
        matchIcon.className = "sf-match-icon " + (isMatch ? "sf-valid" : "sf-invalid");
      });
    }

    const username = document.getElementById("username");
    const availabilityEl = document.getElementById("username-availability");
    if (username && availabilityEl) {
      const checkAvailability = debounce(() => {
        const value = username.value.trim();
        if (value.length < 3) {
          availabilityEl.textContent = "";
          availabilityEl.className = "sf-availability";
          return;
        }
        availabilityEl.textContent = "Checking availability…";
        availabilityEl.className = "sf-availability sf-checking";

        fetch("/api/check-username?username=" + encodeURIComponent(value))
          .then((res) => res.json())
          .then((data) => {
            if (username.value.trim() !== value) return; 
            if (!data.checked) {
              availabilityEl.textContent = "";
              availabilityEl.className = "sf-availability";
              return;
            }
            if (data.available) {
              availabilityEl.textContent = "✓ Username available";
              availabilityEl.className = "sf-availability sf-available";
            } else {
              availabilityEl.textContent = "✗ Username already taken";
              availabilityEl.className = "sf-availability sf-taken";
            }
          })
          .catch(() => {
            availabilityEl.textContent = "";
            availabilityEl.className = "sf-availability";
          });
      }, 400);

      username.addEventListener("input", checkAvailability);
    }

    const bio = document.getElementById("bio");
    const bioCounter = document.getElementById("bio-counter");
    if (bio && bioCounter) {
      bio.addEventListener("input", () => {
        bioCounter.textContent = bio.value.length + " / 200";
      });
    }

    const interestInput = document.getElementById("interestInput");
    const addInterestBtn = document.getElementById("addInterestBtn");
    const chipRow = document.getElementById("interestChips");
    const interestsHidden = document.getElementById("interestsHidden");
    const interestsError = document.getElementById("interests-error");

    if (interestInput && chipRow && interestsHidden) {
      let interests = interestsHidden.value ? interestsHidden.value.split(",").map((s) => s.trim()).filter(Boolean) : [];

      function renderChips() {
        chipRow.innerHTML = "";
        interests.forEach((tag, idx) => {
          const chip = document.createElement("span");
          chip.className = "sf-chip";
          chip.textContent = tag;

          const removeBtn = document.createElement("button");
          removeBtn.type = "button";
          removeBtn.setAttribute("aria-label", "Remove " + tag);
          removeBtn.textContent = "×";
          removeBtn.addEventListener("click", () => {
            interests.splice(idx, 1);
            syncAndRender();
          });

          chip.appendChild(removeBtn);
          chipRow.appendChild(chip);
        });
        interestsHidden.value = interests.join(",");
      }

      function syncAndRender() {
        renderChips();
        if (interestsError) {
          interestsError.textContent = interests.length > 5 ? "Add up to 5 interests only." : "";
        }
      }

      function addInterest() {
        const value = interestInput.value.trim();
        if (!value) return;
        if (interests.length >= 5) {
          if (interestsError) interestsError.textContent = "Add up to 5 interests only.";
          return;
        }
        if (value.length < 2 || value.length > 20) {
          if (interestsError) interestsError.textContent = "Each interest should be 2-20 characters.";
          return;
        }
        if (interests.some((t) => t.toLowerCase() === value.toLowerCase())) {
          interestInput.value = "";
          return;
        }
        interests.push(value);
        interestInput.value = "";
        syncAndRender();
      }

      addInterestBtn.addEventListener("click", addInterest);
      interestInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          addInterest();
        }
      });

      renderChips();
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();

      let hasError = false;
      Object.keys(fields).forEach((name) => {
        const { el, errorEl, validate } = fields[name];
        if (!el) return;
        const value = el.type === "checkbox" ? el.checked : el.value;
        const message = validate(value);
        errorEl.textContent = message;
        el.classList.toggle("is-invalid", Boolean(message));
        if (message) hasError = true;
      });
      updateProgress();

      if (hasError) {
        showToast("Please fix the highlighted fields.", "error");
        return;
      }

      if (window.SF.routerSubmit) {
        window.SF.routerSubmit(form);
      } else {
        form.submit(); 
      }
    });
  }

  function initApiExplorer() {
    const list = document.getElementById("apiList");
    if (!list) return; 

    const createForm = document.getElementById("apiCreateForm");
    const createError = document.getElementById("apiCreateError");
    const responseLog = document.getElementById("apiResponseLog");
    const countEl = document.getElementById("apiCount");
    const searchInput = document.getElementById("apiSearch");
    const refreshBtn = document.getElementById("apiRefreshBtn");
    const editForm = document.getElementById("apiEditForm");
    const editError = document.getElementById("apiEditError");
    const authStatusEl = document.getElementById("apiAuthStatus");

    let currentUserId = null;

    function logResponse(method, url, status, body) {
      if (!responseLog) return;
      responseLog.textContent =
        method + " " + url + "\n" + "Status: " + status + "\n\n" + JSON.stringify(body, null, 2);
    }

    function refreshAuthStatus() {
      return fetch("/api/auth/me")
        .then((res) => res.json())
        .then((data) => {
          currentUserId = data.user ? data.user.id : null;
          if (authStatusEl) {
            authStatusEl.textContent = data.user
              ? "Logged in as " + data.user.username + " (#" + data.user.id + ") — you can edit/delete only this account."
              : "Not logged in — sign up below, or log in, to edit or delete an account.";
          }
        })
        .catch(() => {});
    }

    function renderList(records) {
      list.innerHTML = "";
      if (countEl) countEl.textContent = "(" + records.length + ")";

      if (!records.length) {
        const empty = document.createElement("p");
        empty.className = "text-secondary";
        empty.id = "apiListEmpty";
        empty.textContent = "No records yet — create one on the left.";
        list.appendChild(empty);
        return;
      }

      records.forEach((r) => {
        const isOwner = currentUserId === r.id;

        const card = document.createElement("div");
        card.className = "sf-api-card";

        const main = document.createElement("div");
        main.className = "sf-api-card-main";

        const title = document.createElement("div");
        title.className = "sf-api-card-title";
        title.innerHTML =
          "<span>" + r.username + "</span><span class=\"sf-api-card-id\">#" + r.id + "</span>" +
          (isOwner ? '<span class="sf-owner-badge">you</span>' : "");

        const meta = document.createElement("div");
        meta.className = "sf-api-card-meta";
        meta.textContent =
          r.email + " · age " + r.age + (r.bio ? " · " + r.bio : "") +
          ((r.interests && r.interests.length) ? " · " + r.interests.join(", ") : "");

        main.appendChild(title);
        main.appendChild(meta);

        const actions = document.createElement("div");
        actions.className = "sf-api-card-actions";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "sf-icon-btn";
        editBtn.textContent = "Edit";
        editBtn.disabled = !isOwner;
        editBtn.title = isOwner ? "Edit your account" : "Log in as this account to edit it";
        editBtn.addEventListener("click", () => openEditModal(r));

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "sf-icon-btn sf-icon-btn-danger";
        deleteBtn.textContent = "Delete";
        deleteBtn.disabled = !isOwner;
        deleteBtn.title = isOwner ? "Delete your account" : "Log in as this account to delete it";
        deleteBtn.addEventListener("click", () => deleteRecord(r.id));

        actions.appendChild(editBtn);
        actions.appendChild(deleteBtn);

        card.appendChild(main);
        card.appendChild(actions);
        list.appendChild(card);
      });
    }

    function loadList(query) {
      const url = "/api/registrations" + (query ? "?q=" + encodeURIComponent(query) : "");
      fetch(url)
        .then((res) => res.json().then((body) => ({ res, body })))
        .then(({ res, body }) => {
          logResponse("GET", url, res.status, body);
          renderList(body);
        })
        .catch(() => {
          if (window.SF.showToast) window.SF.showToast("Could not load records.", "error");
        });
    }

    function handleAuthError(status, body) {
      if (status === 401) {
        if (window.SF.showToast) window.SF.showToast("Please log in first.", "error");
        return true;
      }
      if (status === 403) {
        if (window.SF.showToast) window.SF.showToast(body.error || "You can only modify your own account.", "error");
        return true;
      }
      return false;
    }

    function deleteRecord(id) {
      fetch("/api/registrations/" + id, { method: "DELETE" })
        .then((res) => res.json().then((body) => ({ res, body })))
        .then(({ res, body }) => {
          logResponse("DELETE", "/api/registrations/" + id, res.status, body);
          if (handleAuthError(res.status, body)) return;
          if (res.status >= 400) {
            if (window.SF.showToast) window.SF.showToast(body.error || "Delete failed.", "error");
            return;
          }
          if (window.SF.showToast) window.SF.showToast("Account #" + id + " deleted.");
         
          if (id === currentUserId) {
            window.location.reload();
            return;
          }
          loadList(searchInput ? searchInput.value.trim() : "");
        })
        .catch(() => {
          if (window.SF.showToast) window.SF.showToast("Delete failed.", "error");
        });
    }

    let editModalInstance = null;
    function openEditModal(record) {
      document.getElementById("editId").value = record.id;
      document.getElementById("editModalId").textContent = "#" + record.id;
      document.getElementById("editUsername").value = record.username;
      document.getElementById("editEmail").value = record.email;
      document.getElementById("editAge").value = record.age;
      document.getElementById("editBio").value = record.bio || "";
      if (editError) editError.textContent = "";

      const modalEl = document.getElementById("editModal");
      if (window.bootstrap && modalEl) {
        editModalInstance = window.bootstrap.Modal.getOrCreateInstance(modalEl);
        editModalInstance.show();
      }
    }

    if (editForm) {
      editForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const id = document.getElementById("editId").value;
        const payload = {
          username: document.getElementById("editUsername").value,
          email: document.getElementById("editEmail").value,
          age: document.getElementById("editAge").value,
          bio: document.getElementById("editBio").value,
        };

        fetch("/api/registrations/" + id, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
          .then((res) => res.json().then((body) => ({ res, body })))
          .then(({ res, body }) => {
            logResponse("PATCH", "/api/registrations/" + id, res.status, body);
            if (handleAuthError(res.status, body)) return;
            if (res.status >= 400) {
              editError.textContent = Object.values(body.errors || {}).join(" ");
              return;
            }
            if (editModalInstance) editModalInstance.hide();
            loadList(searchInput ? searchInput.value.trim() : "");
            if (window.SF.showToast) window.SF.showToast("Account #" + id + " updated.");
          })
          .catch(() => {
            editError.textContent = "Update failed — try again.";
          });
      });
    }

    if (createForm) {
      createForm.addEventListener("submit", (e) => {
        e.preventDefault();
        createError.textContent = "";

        const payload = {
          username: document.getElementById("apiUsername").value,
          email: document.getElementById("apiEmail").value,
          password: document.getElementById("apiPassword").value,
          confirmPassword: document.getElementById("apiPassword").value,
          age: document.getElementById("apiAge").value,
          gender: document.getElementById("apiGender").value,
          terms: document.getElementById("apiTerms").checked ? "on" : "",
        };

        fetch("/api/registrations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
          .then((res) => res.json().then((body) => ({ res, body })))
          .then(({ res, body }) => {
            logResponse("POST", "/api/registrations", res.status, body);
            if (res.status >= 400) {
              createError.textContent = Object.values(body.errors || {}).join(" ");
              return;
            }
            if (window.SF.showToast) window.SF.showToast("Account #" + body.id + " created — you're logged in.");
            
            window.location.reload();
          })
          .catch(() => {
            createError.textContent = "Request failed — try again.";
          });
      });
    }

    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => loadList(searchInput ? searchInput.value.trim() : ""));
    }

    if (searchInput) {
      searchInput.addEventListener("input", debounce(() => loadList(searchInput.value.trim()), 300));
    }

    refreshAuthStatus().then(() => loadList(""));
  }

  function initPage() {
    initReveal();
    initCounters();
    initTerminal();
    initRegisterForm();
    initApiExplorer();
  }

  window.SF.initPage = initPage;

  document.addEventListener("DOMContentLoaded", initPage);
})();
