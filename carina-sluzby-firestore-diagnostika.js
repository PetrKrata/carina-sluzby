(async function () {
    'use strict';

    // =========================================================
    // DIAGNOSTIKA – viditelné fáze běhu
    // =========================================================

    function diagnostika(text) {
        console.log('[SLUZBY]', text);

        let box = document.getElementById('sluzby-diagnostika');

        if (!box) {
            box = document.createElement('div');
            box.id = 'sluzby-diagnostika';
            box.style.position = 'fixed';
            box.style.top = '15px';
            box.style.right = '15px';
            box.style.zIndex = '2147483647';
            box.style.maxWidth = '420px';
            box.style.padding = '14px 16px';
            box.style.background = '#20242a';
            box.style.color = '#fff';
            box.style.fontFamily = 'Arial, sans-serif';
            box.style.fontSize = '14px';
            box.style.lineHeight = '1.45';
            box.style.borderRadius = '8px';
            box.style.boxShadow = '0 6px 24px rgba(0,0,0,.35)';
            box.style.whiteSpace = 'pre-line';

            const close = document.createElement('button');
            close.textContent = '×';
            close.title = 'Zavřít';
            close.style.float = 'right';
            close.style.marginLeft = '12px';
            close.style.border = '0';
            close.style.background = 'transparent';
            close.style.color = '#fff';
            close.style.fontSize = '20px';
            close.style.cursor = 'pointer';
            close.addEventListener('click', () => box.remove());

            const content = document.createElement('div');
            content.id = 'sluzby-diagnostika-text';

            box.appendChild(close);
            box.appendChild(content);
            document.body.appendChild(box);
        }

        const target = document.getElementById('sluzby-diagnostika-text');
        if (target) {
            target.textContent = text;
        }
    }

    try {
    diagnostika(
        '1/4  Skript spuštěn.\n' +
        'Načítám modré a hnědé pořady z aktuálního měsíce…'
    );


    // =========================================================
    // CARINA -> FIRESTORE
    // Synchronizace MODRÝCH a HNĚDÝCH pořadů z právě otevřeného měsíce.
    //
    // Firestore:
    // projekt: carina-sluzby
    // kolekce: show_staff
    //
    // Existující údaje, které později přidáme k pořadu
    // (např. presenterId a directorId), tento skript nemaže.
    // Zrušený pořad pouze označí aktivni = false.
    // =========================================================

    const FIREBASE = {
        apiKey: "AIzaSyBrjDYQD9MoRIy3QcbOLxGl6k3cNqfeiHo",
        authDomain: "carina-sluzby.firebaseapp.com",
        projectId: "carina-sluzby",
        storageBucket: "carina-sluzby.firebasestorage.app",
        messagingSenderId: "472274457728",
        appId: "1:472274457728:web:a4658b48d75b52ef8bc265"
    };

    const PROJECT_ID = FIREBASE.projectId;
    const DATABASE_ID = '(default)';
    const COLLECTION = 'show_staff';

    const FIRESTORE_BASE =
        `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}` +
        `/databases/${encodeURIComponent(DATABASE_ID)}/documents`;

    // Anonymní autentifikace přes Firebase Auth REST API.
    // Token je pouze v paměti po dobu synchronizace.
    let idToken = '';
    let refreshToken = '';
    let expiresAt = 0;
    let authPending = null;

    async function authenticate() {
        if (idToken && Date.now() < expiresAt - 60000) return idToken;
        if (!authPending) {
            authPending = (async () => {
                const key = encodeURIComponent(FIREBASE.apiKey);
                const response = refreshToken
                    ? await fetch(`https://securetoken.googleapis.com/v1/token?key=${key}`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken })
                    })
                    : await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${key}`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ returnSecureToken: true })
                    });
                if (!response.ok) throw new Error(`Firebase Auth HTTP ${response.status}: ${await response.text()}`);
                const data = await response.json();
                idToken = data.idToken || data.id_token;
                refreshToken = data.refreshToken || data.refresh_token;
                expiresAt = Date.now() + Number(data.expiresIn || data.expires_in || 3600) * 1000;
                if (!idToken) throw new Error('Firebase nevrátil autentifikační token.');
                return idToken;
            })();
        }
        try { return await authPending; }
        finally { authPending = null; }
    }

    async function firestoreFetch(url, options = {}) {
        const token = await authenticate();
        return fetch(url, {
            ...options,
            headers: { ...options.headers, Authorization: `Bearer ${token}` }
        });
    }

    // ---------------------------------------------------------
    // Pomocné funkce pro mřížku Cariny
    // ---------------------------------------------------------

    function gridRowStart(element) {
        let row = parseInt(element.style.gridRowStart, 10);
        if (row) return row;

        const raw = element.style.gridRow || '';
        row = parseInt(raw.split('/')[0], 10);
        return row || null;
    }

    function gridColumnBounds(element) {
        let start = parseInt(element.style.gridColumnStart, 10);
        let end = parseInt(element.style.gridColumnEnd, 10);

        if (start && end) return { start, end };

        const raw = element.style.gridColumn || '';
        const parts = raw.split('/').map(value => parseInt(value.trim(), 10));

        start = start || parts[0];
        end = end || parts[1];

        return { start, end };
    }

    function sloupecNaCas(column) {
        const minuty = (8 * 60) + ((column - 2) * 15);
        const hodiny = Math.floor(minuty / 60);
        const mins = minuty % 60;

        return (
            String(hodiny).padStart(2, '0') +
            ':' +
            String(mins).padStart(2, '0')
        );
    }

    // ---------------------------------------------------------
    // Rozpoznání MODRÝCH a HNĚDÝCH pořadů
    // ---------------------------------------------------------

    function typPoradu(show) {
        const styleText = (show.getAttribute('style') || '')
            .toLowerCase()
            .replace(/\s/g, '');

        const barva = (show.style.backgroundColor || '')
            .toLowerCase()
            .replace(/\s/g, '');

        // MODRÁ #000075
        if (
            styleText.includes('background-color:#000075') ||
            barva === '#000075' ||
            barva === 'rgb(0,0,117)'
        ) {
            return 'modry';
        }

        // HNĚDÁ #800000
        if (
            styleText.includes('background-color:#800000') ||
            barva === '#800000' ||
            barva === 'rgb(128,0,0)'
        ) {
            return 'hnedy';
        }

        return null;
    }

    // ---------------------------------------------------------
    // Datum
    // ---------------------------------------------------------

    function datumNaISO(datum) {
        const cisla = String(datum).match(/\d+/g) || [];
        if (cisla.length < 3) return '';

        const den = Number(cisla[0]);
        const mesic = Number(cisla[1]);
        const rok = Number(cisla[2]);

        if (!den || !mesic || !rok) return '';

        return (
            String(rok).padStart(4, '0') + '-' +
            String(mesic).padStart(2, '0') + '-' +
            String(den).padStart(2, '0')
        );
    }

    function otevrenyMesic() {
        try {
            const url = new URL(window.location.href);
            const rok = Number(url.searchParams.get('year'));
            const mesic = Number(url.searchParams.get('month'));

            if (rok && mesic >= 1 && mesic <= 12) {
                return `${rok}-${String(mesic).padStart(2, '0')}`;
            }
        } catch (e) {}

        return '';
    }

    // ---------------------------------------------------------
    // Stabilní ID dokumentu
    // ---------------------------------------------------------

    function jednoduchyHash(text) {
        let hash = 2166136261;

        for (let i = 0; i < text.length; i++) {
            hash ^= text.charCodeAt(i);
            hash = Math.imul(hash, 16777619);
        }

        return (hash >>> 0).toString(16).padStart(8, '0');
    }

    function idPoradu(porad) {
        if (porad.uuid) {
            return 'carina_' + String(porad.uuid)
                .replace(/[^a-zA-Z0-9_-]/g, '_');
        }

        return 'fallback_' + jednoduchyHash(
            `${porad.datumISO}|${porad.cas}|${porad.nazev}`
        );
    }

    // ---------------------------------------------------------
    // Firestore REST pomocné funkce
    // ---------------------------------------------------------

    function firestoreFields(porad) {
        return {
            date: { stringValue: porad.datumISO },
            time: { stringValue: porad.cas },
            title: { stringValue: porad.nazev },
            type: { stringValue: porad.typ === "modry" ? "Školní" : "Veřejnost" },
            datum: { stringValue: porad.datum },
            datumISO: { stringValue: porad.datumISO },
            cas: { stringValue: porad.cas },
            nazev: { stringValue: porad.nazev },
            typ: { stringValue: porad.typ },
            mesic: { stringValue: porad.mesic },
            uuid: { stringValue: porad.uuid || '' },
            aktivni: { booleanValue: true },
            zdroj: { stringValue: 'Carina' },
            aktualizovano: { timestampValue: new Date().toISOString() }
        };
    }

    async function ulozPorad(porad) {
        const docId = idPoradu(porad);

        const fieldPaths = [
            'date', 'time', 'title', 'type',
            'datum',
            'datumISO',
            'cas',
            'nazev',
            'typ',
            'mesic',
            'uuid',
            'aktivni',
            'zdroj',
            'aktualizovano'
        ];

        const query = fieldPaths
            .map(field => 'updateMask.fieldPaths=' + encodeURIComponent(field))
            .join('&');

        const url =
            `${FIRESTORE_BASE}/${COLLECTION}/${encodeURIComponent(docId)}?${query}`;

        const response = await firestoreFetch(url, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                fields: firestoreFields(porad)
            })
        });

        if (!response.ok) {
            const text = await response.text();
            throw new Error(
                `Firestore zápis ${docId}: HTTP ${response.status}\n${text}`
            );
        }

        return docId;
    }

    async function nactiDokumentyMesice(mesic) {
        const url =
            `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}` +
            `/databases/${encodeURIComponent(DATABASE_ID)}/documents:runQuery`;

        const response = await firestoreFetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                structuredQuery: {
                    from: [
                        { collectionId: COLLECTION }
                    ],
                    where: {
                        fieldFilter: {
                            field: { fieldPath: 'mesic' },
                            op: 'EQUAL',
                            value: { stringValue: mesic }
                        }
                    }
                }
            })
        });

        if (!response.ok) {
            const text = await response.text();
            throw new Error(
                `Firestore čtení měsíce: HTTP ${response.status}\n${text}`
            );
        }

        const rows = await response.json();

        return rows
            .filter(row => row.document)
            .map(row => {
                const name = row.document.name || '';
                const docId = decodeURIComponent(name.split('/').pop());

                return {
                    docId,
                    document: row.document
                };
            });
    }

    async function oznacNeaktivni(docId) {
        const url =
            `${FIRESTORE_BASE}/${COLLECTION}/${encodeURIComponent(docId)}` +
            `?updateMask.fieldPaths=aktivni&updateMask.fieldPaths=aktualizovano`;

        const response = await firestoreFetch(url, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                fields: {
                    aktivni: { booleanValue: false },
                    aktualizovano: { timestampValue: new Date().toISOString() }
                }
            })
        });

        if (!response.ok) {
            const text = await response.text();
            throw new Error(
                `Firestore deaktivace ${docId}: HTTP ${response.status}\n${text}`
            );
        }
    }

    // ---------------------------------------------------------
    // 1. Zjištění data podle řádku
    // ---------------------------------------------------------

    const dnyPodleRadku = new Map();

    document
        .querySelectorAll('.day[data-date]')
        .forEach(day => {
            const row = gridRowStart(day);
            const datum = day.dataset.date;

            if (row && datum) {
                dnyPodleRadku.set(row, datum);
            }
        });

    if (dnyPodleRadku.size === 0) {
        alert(
            'Nenalezl jsem měsíční kalendář Cariny.\n\n' +
            'Otevři prosím měsíční rozvrh a spusť skript znovu.'
        );
        return;
    }

    // ---------------------------------------------------------
    // 2. Načtení modrých + hnědých pořadů
    // ---------------------------------------------------------

    const porady = [];

    document
        .querySelectorAll('.show')
        .forEach(show => {
            const typ = typPoradu(show);
            if (!typ) return;

            const nameElement = show.querySelector('.name');
            if (!nameElement) return;

            const nazev = nameElement.textContent.trim();
            if (!nazev) return;

            const row = gridRowStart(show);
            const columns = gridColumnBounds(show);

            if (!row || !columns.start) return;

            const datum = dnyPodleRadku.get(row);
            if (!datum) return;

            const datumISO = datumNaISO(datum);
            if (!datumISO) return;

            const cas = sloupecNaCas(columns.start);
            const uuid = show.dataset.uuid || '';

            porady.push({
                datum,
                datumISO,
                cas,
                nazev,
                typ,
                uuid,
                mesic: datumISO.slice(0, 7)
            });
        });

    if (porady.length === 0) {
        alert(
            'V otevřeném měsíci nebyly nalezeny žádné modré ani hnědé pořady.'
        );
        return;
    }

    // Pokud by DOM obsahoval stejný pořad vícekrát, ponecháme jeden.
    const jedinecnePorady = [
        ...new Map(
            porady.map(porad => [idPoradu(porad), porad])
        ).values()
    ];


    diagnostika(
        '2/4  Pořady načteny z Cariny.\n' +
        `Nalezeno: ${jedinecnePorady.length}\n` +
        `Modré: ${jedinecnePorady.filter(p => p.typ === 'modry').length}\n` +
        `Hnědé: ${jedinecnePorady.filter(p => p.typ === 'hnedy').length}`
    );

    // Měsíc vezmeme primárně z dat; URL slouží jako kontrola.
    const mesice = [...new Set(jedinecnePorady.map(p => p.mesic))];

    if (mesice.length !== 1) {
        alert(
            'Skript našel pořady z více než jednoho měsíce.\n\n' +
            'Otevři prosím standardní měsíční pohled Cariny.'
        );
        return;
    }

    const mesic = mesice[0];
    const mesicURL = otevrenyMesic();

    if (mesicURL && mesicURL !== mesic) {
        alert('Měsíc v URL neodpovídá načteným datům. Synchronizace zastavena.');
        return;
    }

    // ---------------------------------------------------------
    // 3. Potvrzení
    // ---------------------------------------------------------

    const modre = jedinecnePorady.filter(p => p.typ === 'modry').length;
    const hnede = jedinecnePorady.filter(p => p.typ === 'hnedy').length;

    const potvrdit = confirm(
        `Synchronizovat pořady ${mesic} do carina-sluzby?\n\n` +
        `Modré: ${modre}\n` +
        `Hnědé: ${hnede}\n` +
        `Celkem: ${jedinecnePorady.length}\n\n` +
        `Existující evidence uvádění a režie se nepřepíše.`
    );

    if (!potvrdit) return;
    await authenticate();

    // ---------------------------------------------------------
    // 4. Zápis
    // ---------------------------------------------------------

    const uspesneIDs = new Set();
    const chyby = [];

    // Píšeme po menších skupinách, aby nebyl prohlížeč zahlcen.
    const DAVKA = 10;

    for (let i = 0; i < jedinecnePorady.length; i += DAVKA) {
        const davka = jedinecnePorady.slice(i, i + DAVKA);

        const vysledky = await Promise.allSettled(
            davka.map(async porad => {
                const docId = await ulozPorad(porad);
                return { docId, porad };
            })
        );

        vysledky.forEach(vysledek => {
            if (vysledek.status === 'fulfilled') {
                uspesneIDs.add(vysledek.value.docId);
            } else {
                chyby.push(vysledek.reason);
                console.error(vysledek.reason);
            }
        });
    }


    diagnostika(
        '3/4  Zápis do Firestore dokončen.\n' +
        `Úspěšně zapsáno / aktualizováno: ${uspesneIDs.size}\n` +
        `Chyby zápisu: ${chyby.length}\n\n` +
        'Nyní probíhá kontrolní čtení z Firestore…'
    );

    // ---------------------------------------------------------
    // 5. Pořady, které z Cariny zmizely, pouze deaktivujeme
    // ---------------------------------------------------------

    let deaktivovano = 0;

    try {
        if (chyby.length) throw new Error("Deaktivace přeskočena: některé zápisy selhaly.");
        const existujici = await nactiDokumentyMesice(mesic);

        const stareDokumenty = existujici.filter(
            item => !uspesneIDs.has(item.docId) && firestoreBoolean(item.document.fields, "aktivni")
        );

        for (let i = 0; i < stareDokumenty.length; i += DAVKA) {
            const davka = stareDokumenty.slice(i, i + DAVKA);

            const vysledky = await Promise.allSettled(
                davka.map(item => oznacNeaktivni(item.docId))
            );

            vysledky.forEach((vysledek, index) => {
                if (vysledek.status === 'fulfilled') {
                    deaktivovano++;
                } else {
                    chyby.push(vysledek.reason);
                    console.error(vysledek.reason);
                }
            });
        }
    } catch (error) {
        chyby.push(error);
        console.error(error);
    }


    // ---------------------------------------------------------
    // 6. Ověření zápisu
    // ---------------------------------------------------------

    async function nactiDokument(docId) {
        const url =
            `${FIRESTORE_BASE}/${COLLECTION}/${encodeURIComponent(docId)}`;

        const response = await firestoreFetch(url, {
            method: 'GET'
        });

        if (!response.ok) {
            const body = await response.text();
            throw new Error(
                `Ověření dokumentu ${docId}: HTTP ${response.status}\n${body}`
            );
        }

        return await response.json();
    }

    function firestoreString(fields, key) {
        return fields?.[key]?.stringValue ?? '';
    }

    function firestoreBoolean(fields, key) {
        return fields?.[key]?.booleanValue ?? false;
    }

    async function overZapis(porady) {
        const chybyOvereni = [];

        for (const porad of porady) {
            const docId = idPoradu(porad);

            try {
                const doc = await nactiDokument(docId);
                const f = doc.fields || {};

                const ok =
                    firestoreString(f, 'date') === porad.datumISO &&
                    firestoreString(f, 'time') === porad.cas &&
                    firestoreString(f, 'title') === porad.nazev &&
                    firestoreString(f, 'type') === (porad.typ === 'modry' ? 'Školní' : 'Veřejnost') &&
                    firestoreString(f, 'datumISO') === porad.datumISO &&
                    firestoreString(f, 'cas') === porad.cas &&
                    firestoreString(f, 'nazev') === porad.nazev &&
                    firestoreString(f, 'typ') === porad.typ &&
                    firestoreString(f, 'mesic') === porad.mesic &&
                    firestoreBoolean(f, 'aktivni') === true;

                if (!ok) {
                    chybyOvereni.push(
                        `Nesouhlasí data: ${porad.datumISO} ${porad.cas} ${porad.nazev}`
                    );
                }
            } catch (error) {
                chybyOvereni.push(error.message);
            }
        }

        return chybyOvereni;
    }

    const chybyOvereni = await overZapis(jedinecnePorady);

    // ---------------------------------------------------------
    // 7. Hotovo
    // ---------------------------------------------------------

    const vsechnyChyby = [
        ...chyby.map(chyba => chyba?.message || String(chyba)),
        ...chybyOvereni
    ];

    if (vsechnyChyby.length === 0) {
        diagnostika(
            '4/4  ✅ HOTOVO – kontrola úspěšná.\n' +
            `Měsíc: ${mesic}\n` +
            `Uloženo / aktualizováno: ${uspesneIDs.size}\n` +
            `Ověřeno ve Firestore: ${jedinecnePorady.length}\n` +
            `Označeno jako zrušené: ${deaktivovano}\n\n` +
            'Všechna kontrolovaná data po zpětném načtení odpovídají.'
        );

        alert(
            `✅ Synchronizace a kontrola dokončena.\n\n` +
            `Měsíc: ${mesic}\n` +
            `Uloženo / aktualizováno: ${uspesneIDs.size}\n` +
            `Ověřeno: ${jedinecnePorady.length}\n` +
            `Označeno jako zrušené: ${deaktivovano}\n\n` +
            `Všechna data byla po zápisu z Firestore znovu načtena a odpovídají.`
        );
    } else {
        console.error('Chyby synchronizace / ověření:', vsechnyChyby);

        diagnostika(
            '4/4  ⚠ KONTROLA NAŠLA PROBLÉM.\n' +
            `Úspěšně uloženo: ${uspesneIDs.size}\n` +
            `Ověřeno bez chyby: ${jedinecnePorady.length - chybyOvereni.length}\n` +
            `Označeno jako zrušené: ${deaktivovano}\n` +
            `Celkem chyb: ${vsechnyChyby.length}\n\n` +
            'Podrobnosti najdeš v konzoli F12.'
        );

        alert(
            `⚠ Synchronizace skončila s problémem.\n\n` +
            `Úspěšně uloženo: ${uspesneIDs.size}\n` +
            `Ověřeno bez chyby: ${jedinecnePorady.length - chybyOvereni.length}\n` +
            `Označeno jako zrušené: ${deaktivovano}\n` +
            `Chyb: ${vsechnyChyby.length}\n\n` +
            `Podrobnosti jsou v konzoli prohlížeče (F12).`
        );
    }


    } catch (error) {
        console.error('[SLUZBY] Neočekávaná chyba:', error);

        try {
            diagnostika(
                '❌ Skript se zastavil chybou.\n\n' +
                (error?.message || String(error)) +
                '\n\nPodrobnosti jsou v konzoli F12.'
            );
        } catch (e) {}

        alert(
            '❌ Synchronizace se zastavila chybou.\n\n' +
            (error?.message || String(error)) +
            '\n\nPodrobnosti jsou v konzoli F12.'
        );
    }
})();
