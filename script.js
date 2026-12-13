// ===== Podešavanja =====
// Email na koji stižu upiti (koristi se za mailto rezervnu opciju).
var MY_EMAIL = "iiikuu187@proton.me";
var DISCORD_NAME = "iku4291";

// Animacije su uvek uključene (ignoriše Windows/browser podešavanje "reduce motion")
var reduceMotion = false;
var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

document.getElementById("year").textContent = new Date().getFullYear();

// ===== Kontakt forma =====
// Forma je spremna za servis za slanje poruka (npr. Formspree, Web3Forms, Getform...).
// Da je povežeš: upiši URL servisa u atribut data-endpoint na <form id="contact-form"> u HTML-u.
// Dok je data-endpoint prazan, forma NE šalje poruku sama — otvara tvoju mail aplikaciju (mailto).
(function () {
    var form = document.getElementById("contact-form");
    var status = document.getElementById("form-status");
    var fields = ["name", "email", "subject", "message"];
    var messages = {
        name: "Upiši svoje ime.",
        email: "Upiši svoj email.",
        subject: "Upiši naslov upita.",
        message: "Upiši poruku."
    };
    var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    function setError(id, text) {
        var input = document.getElementById(id);
        var err = document.getElementById(id + "-error");
        err.textContent = text || "";
        if (text) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
    }

    function validateField(id) {
        var v = document.getElementById(id).value.trim();
        if (!v) { setError(id, messages[id]); return false; }
        if (id === "email" && !emailRe.test(v)) { setError(id, "Upiši ispravan email, npr. ime@primer.com."); return false; }
        setError(id, "");
        return true;
    }

    fields.forEach(function (id) {
        var el = document.getElementById(id);
        el.addEventListener("blur", function () { if (el.value !== "" || el.hasAttribute("aria-invalid")) validateField(id); });
        el.addEventListener("input", function () { if (el.hasAttribute("aria-invalid")) validateField(id); });
    });

    function setStatus(text, kind) {
        status.textContent = text;
        status.className = "status" + (kind ? " " + kind : "");
    }

    form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var firstBad = null;
        fields.forEach(function (id) {
            if (!validateField(id) && !firstBad) firstBad = id;
        });
        if (firstBad) {
            setStatus("Proveri označena polja i pokušaj ponovo.", "error");
            document.getElementById(firstBad).focus();
            return;
        }

        var data = {
            name: document.getElementById("name").value.trim(),
            email: document.getElementById("email").value.trim(),
            subject: document.getElementById("subject").value.trim(),
            message: document.getElementById("message").value.trim()
        };
        var endpoint = (form.dataset.endpoint || "").trim();

        // Honeypot: botovi popune skriveno polje — tiho odbaci
        if (form.elements["_gotcha"] && form.elements["_gotcha"].value) return;

        if (endpoint) {
            var btn = form.querySelector("button[type=submit]");
            btn.disabled = true;
            setStatus("Šaljem upit...", "");
            fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json", "Accept": "application/json" },
                body: JSON.stringify(data)
            }).then(function (res) {
                if (!res.ok) throw new Error("HTTP " + res.status);
                form.reset();
                setStatus("Upit je poslat. Javiću ti se uskoro.", "ok");
            }).catch(function () {
                setStatus("Slanje nije uspelo. Pokušaj ponovo ili mi piši direktno na " + MY_EMAIL + ".", "error");
            }).then(function () { btn.disabled = false; });
            return;
        }

        // Rezervna opcija dok servis nije povezan: otvara mail aplikaciju sa popunjenom porukom
        var body = data.message + "\n\n— " + data.name + " (" + data.email + ")";
        window.location.href = "mailto:" + MY_EMAIL +
            "?subject=" + encodeURIComponent(data.subject) +
            "&body=" + encodeURIComponent(body);
        setStatus("Otvaram tvoju mail aplikaciju. Poruka je poslata tek kada je pošalješ iz nje. Ako se ništa ne otvori, piši mi na " + MY_EMAIL + ".", "");
    });
})();

// ===== Discord: kopiranje korisničkog imena =====
(function () {
    var btn = document.getElementById("discord-btn");
    var note = document.getElementById("copy-status");
    var timer;

    function show(text, kind) {
        note.textContent = text;
        note.className = "status copy-status" + (kind ? " " + kind : "");
        clearTimeout(timer);
        timer = setTimeout(function () { note.textContent = ""; }, 2500);
    }

    function legacyCopy(text) {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
        ta.remove();
        return ok;
    }

    btn.addEventListener("click", function () {
        var ok = function () { show("Kopirano: " + DISCORD_NAME, "ok"); };
        var fail = function () {
            if (legacyCopy(DISCORD_NAME)) ok();
            else show("Kopiranje nije uspelo. Discord: " + DISCORD_NAME, "error");
        };
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(DISCORD_NAME).then(ok, fail);
        else fail();
    });
})();

// ===== Jedinstveni motor kretanja: kursor, nagib kartica, magnetna dugmad, paralaksa =====
// Sve se računa u JEDNOJ rAF petlji i piše samo u transform/translate/CSS promenljive.
(function () {
    if (!finePointer || reduceMotion) return;
    var dot = document.querySelector(".cursor-dot");
    var ring = document.querySelector(".cursor-ring");
    var hero = document.querySelector(".hero");
    var layers = [].slice.call(document.querySelectorAll(".hero-art .layer"));
    var glow = document.querySelector(".hero-art .glow");
    var m = { x: -100, y: -100 }, r = { x: -100, y: -100 };
    var p = { x: 0, y: 0, tx: 0, ty: 0 };          // paralaksa miša (-1..1)
    var s = { y: 0 };                               // zaglađen skrol
    var tilt = null;                                // aktivna kartica {el, x, y, tx, ty}
    var mag = null;                                 // aktivno dugme {el, x, y, tx, ty}
    var raf = 0;

    function kick() { if (!raf) raf = requestAnimationFrame(tick); }
    function lerp(a, b, k) { return a + (b - a) * k; }

    function tick() {
        var busy = false;
        // kursor
        dot.style.transform = "translate3d(" + m.x + "px," + m.y + "px,0)";
        r.x = m.x; r.y = m.y; // prsten je uvek tačno na tački kursora
        // `translate` (ne `transform`): CSS `scale` se primenjuje spolja pa bi na hoveru množio poziciju
        ring.style.translate = r.x + "px " + r.y + "px";

        // nagib kartice
        if (tilt) {
            tilt.x = lerp(tilt.x, tilt.tx, 0.14); tilt.y = lerp(tilt.y, tilt.ty, 0.14);
            tilt.el.style.setProperty("--rx", tilt.x.toFixed(2) + "deg");
            tilt.el.style.setProperty("--ry", tilt.y.toFixed(2) + "deg");
            if (Math.abs(tilt.x - tilt.tx) > 0.02 || Math.abs(tilt.y - tilt.ty) > 0.02) busy = true;
            else if (tilt.tx === 0 && tilt.ty === 0) tilt = null;
        }
        // magnetno dugme (koristi `translate`, ne dira CSS transform hovera)
        if (mag) {
            mag.x = lerp(mag.x, mag.tx, 0.18); mag.y = lerp(mag.y, mag.ty, 0.18);
            mag.el.style.translate = mag.x.toFixed(2) + "px " + mag.y.toFixed(2) + "px";
            if (Math.abs(mag.x - mag.tx) > 0.05 || Math.abs(mag.y - mag.ty) > 0.05) busy = true;
            else if (mag.tx === 0 && mag.ty === 0) { mag.el.style.translate = ""; mag = null; }
        }
        // hero paralaksa: svaki sloj ima svoju dubinu (različite brzine)
        var sy = window.scrollY, heroOn = sy < hero.offsetHeight;
        if (heroOn) {
            p.x = lerp(p.x, p.tx, 0.06); p.y = lerp(p.y, p.ty, 0.06);
            s.y = lerp(s.y, sy, 0.1);
            for (var i = 0; i < layers.length; i++) {
                var d = parseFloat(layers[i].dataset.depth) || 0.5;
                layers[i].style.translate = (p.x * d * 16).toFixed(2) + "px " + (p.y * d * 10 - s.y * d * 0.07).toFixed(2) + "px";
            }
            glow.style.translate = (p.x * -10).toFixed(1) + "px " + (s.y * 0.18).toFixed(1) + "px";
            if (Math.abs(p.x - p.tx) > 0.001 || Math.abs(p.y - p.ty) > 0.001 || Math.abs(s.y - sy) > 0.3) busy = true;
        }
        raf = busy ? requestAnimationFrame(tick) : 0;
    }

    document.addEventListener("mousemove", function (e) {
        m.x = e.clientX; m.y = e.clientY;
        if (!document.body.classList.contains("has-cursor")) { r.x = m.x; r.y = m.y; document.body.classList.add("has-cursor"); }
        p.tx = e.clientX / window.innerWidth - 0.5; p.ty = e.clientY / window.innerHeight - 0.5;
        p.tx *= 2; p.ty *= 2;
        kick();
    }, { passive: true });
    window.addEventListener("scroll", kick, { passive: true });
    document.documentElement.addEventListener("mouseleave", function () { document.body.classList.remove("has-cursor"); p.tx = p.ty = 0; if (tilt) tilt.tx = tilt.ty = 0; kick(); });
    document.addEventListener("mousedown", function () { ring.classList.add("down"); });
    document.addEventListener("mouseup", function () { ring.classList.remove("down"); });
    document.addEventListener("mouseover", function (e) {
        ring.classList.toggle("hover", !!e.target.closest("a, button, .card, .social"));
    });

    // 3D nagib kartica (blag, 5°) — vrednosti idu u CSS promenljive, hover lift ostaje u CSS-u
    document.querySelectorAll(".card").forEach(function (c) {
        c.addEventListener("mousemove", function (e) {
            var b = c.getBoundingClientRect();
            var x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
            c.style.setProperty("--mx", (e.clientX - b.left) + "px");
            c.style.setProperty("--my", (e.clientY - b.top) + "px");
            if (!tilt || tilt.el !== c) {
                if (tilt) { tilt.tx = tilt.ty = 0; }
                tilt = { el: c, x: 0, y: 0, tx: 0, ty: 0 };
            }
            tilt.tx = -y * 5; tilt.ty = x * 5;
            kick();
        });
        c.addEventListener("mouseleave", function () { if (tilt && tilt.el === c) { tilt.tx = tilt.ty = 0; kick(); } });
    });

    // Magnetna dugmad (suptilno, 12%)
    document.querySelectorAll(".btn, .social").forEach(function (b) {
        b.addEventListener("mousemove", function (e) {
            var q = b.getBoundingClientRect();
            if (!mag || mag.el !== b) {
                if (mag) mag.el.style.translate = "";
                mag = { el: b, x: 0, y: 0, tx: 0, ty: 0 };
            }
            mag.tx = (e.clientX - (q.left + q.width / 2)) * 0.12;
            mag.ty = (e.clientY - (q.top + q.height / 2)) * 0.12;
            kick();
        });
        b.addEventListener("mouseleave", function () { if (mag && mag.el === b) { mag.tx = mag.ty = 0; kick(); } });
    });
})();

// ===== Animacije pri skrolu =====
(function () {
    var nav = document.querySelector(".nav");
    var bar = document.createElement("div");
    bar.className = "scroll-progress";
    bar.setAttribute("aria-hidden", "true");
    document.body.appendChild(bar);
    var orbs = document.querySelector(".ambient");
    var lastY = 0, ticking = false;

    function onScroll() {
        var y = window.scrollY, max = document.documentElement.scrollHeight - window.innerHeight;
        bar.style.transform = "scaleX(" + (max > 0 ? y / max : 0) + ")";
        nav.classList.toggle("scrolled", y > 40);
        nav.classList.toggle("hide", y > lastY && y > 400);
        if (!reduceMotion) orbs.style.setProperty("--sy", (y * -0.06).toFixed(1) + "px");
        lastY = y;
        ticking = false;
    }
    window.addEventListener("scroll", function () {
        if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
    }, { passive: true });
    onScroll();

    // Aktivni link u navigaciji
    var links = document.querySelectorAll(".nav-links a");
    var sio = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
            if (!e.isIntersecting) return;
            links.forEach(function (a) {
                a.classList.toggle("active", a.getAttribute("href") === "#" + e.target.id);
            });
        });
    }, { threshold: 0.45 });
    document.querySelectorAll("section[id]").forEach(function (s) { sio.observe(s); });

    if (reduceMotion) return;
    document.documentElement.classList.add("js");

    // Reveal na skrol sa stagger efektom
    var groups = [
        [".section .title, .sub, .form, .socials, .price-card", "", 0],
        [".card", "", 0.09],
        [".step", "from-left", 0.12],
        [".service", "from-right", 0.08]
    ];
    var targets = [];
    groups.forEach(function (g) {
        document.querySelectorAll(g[0]).forEach(function (el, i) {
            if (el.classList.contains("reveal")) return;
            el.classList.add("reveal");
            if (g[1]) el.classList.add(g[1]);
            el.style.setProperty("--d", ((g[0] === ".card" ? i % 3 : i) * g[2]) + "s");
            targets.push(el);
        });
    });
    var rio = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
            if (!e.isIntersecting) return;
            var el = e.target;
            el.classList.add("in");
            rio.unobserve(el);
            setTimeout(function () {
                el.style.removeProperty("--d");
                el.classList.remove("reveal", "from-left", "from-right", "in");
            }, 1400);
        });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    targets.forEach(function (t) { rio.observe(t); });

    // Diskretan sneg u hero sekciji (pauzira se van ekrana; malo čestica, nula na telefonu)
    var hero = document.querySelector(".hero");
    if (!finePointer) return;
    var cv = document.createElement("canvas");
    cv.className = "snow";
    cv.setAttribute("aria-hidden", "true");
    hero.insertBefore(cv, hero.firstChild);
    var ctx = cv.getContext("2d");
    var w = 0, h = 0, flakes = [], visible = true, raf = 0;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    function make(initial) {
        var rr = 0.8 + Math.random() * 1.8;
        return { x: Math.random() * w, y: initial ? Math.random() * h : -10, r: rr,
                 vy: 0.15 + rr * 0.14, ph: Math.random() * 6.28, sw: 0.2 + Math.random() * 0.4, a: 0.15 + Math.random() * 0.3 };
    }
    function resize() {
        w = hero.clientWidth; h = hero.clientHeight;
        cv.width = w * dpr; cv.height = h * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var n = Math.round(Math.min(w * h / 30000, 36));
        while (flakes.length < n) flakes.push(make(true));
        flakes.length = n;
    }
    function frame() {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = "#e9d5ff";
        for (var i = 0; i < flakes.length; i++) {
            var f = flakes[i];
            f.ph += 0.008; f.y += f.vy; f.x += Math.sin(f.ph) * f.sw;
            if (f.y > h + 10) { flakes[i] = make(false); continue; }
            ctx.globalAlpha = f.a;
            ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.2832); ctx.fill();
        }
        raf = visible ? requestAnimationFrame(frame) : 0;
    }
    function resume() { if (visible && !raf) raf = requestAnimationFrame(frame); }
    resize();
    window.addEventListener("resize", resize);
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting && !document.hidden; resume(); }).observe(hero);
    document.addEventListener("visibilitychange", function () { visible = !document.hidden; resume(); });
    raf = requestAnimationFrame(frame);
})();
