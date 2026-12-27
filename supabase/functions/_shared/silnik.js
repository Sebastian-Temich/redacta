// Zbudowane z packages/silnik poleceniem `pnpm --filter @redacta/silnik zbuduj`. Nie edytuj.
// src/tekst.ts
var SLOWO = /^[\p{L}\p{N}\p{M}]/u;
var NIEWIDOCZNY = /^\p{Cf}/u;
var ODSTEP = /^[\s\p{Cc}]/u;
var MYSLNIK = /^[\p{Pd}\u2212]/u;
var CUDZYSLOW = /^[\u201C-\u201F\u00AB\u00BB\u2033]/u;
var APOSTROF = /^[\u2018-\u201B\u2039\u203A\u2032\u00B4`]/u;
/** Kody, którymi Word oddaje w tekście twardy łącznik i miękki dywiz. */
var LACZNIK_WORDA = 30;
var DYWIZ_WORDA = 31;
function zamien(znak) {
	const kod = znak.charCodeAt(0);
	if (kod === DYWIZ_WORDA || NIEWIDOCZNY.test(znak)) return "";
	if (kod === LACZNIK_WORDA || MYSLNIK.test(znak)) return "-";
	if (ODSTEP.test(znak)) return " ";
	if (CUDZYSLOW.test(znak)) return "\"";
	if (APOSTROF.test(znak)) return "'";
	return znak.normalize("NFC").toLowerCase();
}
/**
* Jednakowa wielkość liter, pojedyncze spacje, jeden rodzaj myślnika i cudzysłowu, bez znaków niewidocznych.
* Litera i jej osobno zapisany znak diakrytyczny („z” + kropka) to jeden znak.
*/
function ujednolic(oryginal) {
	const wynik = {
		tekst: "",
		poczatki: [],
		konce: [],
		slowo: []
	};
	let poprzedni = "";
	for (const { 0: znak, index } of oryginal.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
		const nowy = zamien(znak);
		if (!nowy) continue;
		const koniec = index + znak.length;
		if (nowy === " " && poprzedni === " ") {
			wynik.konce[wynik.konce.length - 1] = koniec;
			continue;
		}
		const slowo = SLOWO.test(nowy);
		for (let i = 0; i < nowy.length; i++) {
			wynik.poczatki.push(index);
			wynik.konce.push(koniec);
			wynik.slowo.push(slowo);
		}
		wynik.tekst += nowy;
		poprzedni = nowy;
	}
	return wynik;
}
// src/szukanie.ts
function wzorzec(fraza) {
	const { tekst, slowo } = ujednolic(fraza.trim());
	if (!tekst) return void 0;
	const czesci = [];
	let od = 0;
	for (let i = 1; i < tekst.length; i++) {
		if (tekst[i] !== "*" || !slowo[i - 1] || slowo[i + 1]) continue;
		czesci.push(tekst.slice(od, i));
		od = i + 1;
	}
	czesci.push(tekst.slice(od));
	return {
		czesci,
		odSlowa: slowo[0] === true,
		doSlowa: slowo[tekst.length - 1] === true
	};
}
/** Koniec dopasowania, które zaczyna się w `start`, albo -1. Bez nawrotów, więc czas jest liniowy. */
function dopasuj({ tekst, slowo }, { czesci, doSlowa }, start) {
	let i = start;
	for (const [nr, czesc] of czesci.entries()) {
		if (nr > 0) while (slowo[i]) i++;
		if (!tekst.startsWith(czesc, i)) return -1;
		i += czesc.length;
	}
	return doSlowa && slowo[i] ? -1 : i;
}
function znajdz(akapit, nr, szukany) {
	const wynik = [];
	const [pierwsza = ""] = szukany.czesci;
	let i = akapit.tekst.indexOf(pierwsza);
	while (i >= 0) {
		const koniec = szukany.odSlowa && akapit.slowo[i - 1] ? -1 : dopasuj(akapit, szukany, i);
		if (koniec > i) {
			const start = akapit.poczatki[i];
			wynik.push({
				akapit: nr,
				start,
				dlugosc: akapit.konce[koniec - 1] - start
			});
		}
		i = akapit.tekst.indexOf(pierwsza, koniec > i ? koniec : i + 1);
	}
	return wynik;
}
/** Kolejność dokumentu, bez miejsc zawartych w innym znalezionym miejscu. */
function uporzadkuj(polozenia) {
	polozenia.sort((a, b) => a.akapit - b.akapit || a.start - b.start || b.dlugosc - a.dlugosc);
	const wynik = [];
	for (const p of polozenia) {
		const ostatnie = wynik.at(-1);
		if (!(ostatnie?.akapit === p.akapit && p.start + p.dlugosc <= ostatnie.start + ostatnie.dlugosc)) wynik.push(p);
	}
	return wynik;
}
/** Dzieli zwykły tekst, np. umowy testowej, na akapity. Tekst z Worda jest już podzielony. */
function akapityZTekstu(tekst) {
	return tekst.split(/\r\n|[\n\r\u2029]/);
}
/**
* Sprawdza, które punkty listy mają zapis w dokumencie (W-08/R7, R8). Każdy element `akapity` to jeden akapit,
* także gdy zawiera łamanie wiersza. Fraza nie staje się wyrażeniem regularnym, więc nie zawiesi panelu.
*/
function sprawdzDokument(akapity, punkty) {
	const ujednolicone = akapity.map(ujednolic);
	return punkty.map(({ id, waga, frazy }) => {
		const wzorce = frazy.map(wzorzec).filter((w) => w !== void 0);
		const polozenia = uporzadkuj(ujednolicone.flatMap((a, nr) => wzorce.flatMap((w) => znajdz(a, nr, w))));
		return {
			id,
			waga,
			stan: polozenia.length > 0 ? "jest" : "brak",
			polozenia
		};
	});
}
// src/skrot.ts
/**
* Skrót HMAC-SHA-256 ujednoliconego tekstu z kluczem organizacji, szesnastkowo. Rozpoznaje ten sam dokument
* bez zapisywania czegokolwiek w pliku (ADR-006). Puste akapity nie mają znaczenia, kolejność akapitów ma.
*/
async function skrotDokumentu(akapity, klucz) {
	if (klucz.length === 0) throw new Error("Skrót dokumentu wymaga klucza organizacji.");
	const tekst = akapity.map((a) => ujednolic(a).tekst.trim()).filter(Boolean).join("\n");
	const kluczHmac = await crypto.subtle.importKey("raw", klucz, {
		name: "HMAC",
		hash: "SHA-256"
	}, false, ["sign"]);
	const skrot = await crypto.subtle.sign("HMAC", kluczHmac, new TextEncoder().encode(tekst));
	return Array.from(new Uint8Array(skrot), (b) => b.toString(16).padStart(2, "0")).join("");
}
export { akapityZTekstu, skrotDokumentu, sprawdzDokument };
