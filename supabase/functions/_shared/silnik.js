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
* Dwie frazy z tym samym kluczem to dla silnika jedna fraza. Schemat list w packages/kontrakt importuje tę funkcję
* wprost z tego pliku, żeby powtórzenia liczył tak samo, dlatego plik nie może mieć zależności.
*/
var kluczFrazy = (fraza) => ujednolic(fraza.trim()).tekst;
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
// src/wzorce.ts
/** Szukanie jednej frazy w dokumencie. Wewnętrzne: index.ts eksportuje stąd tylko typ `Polozenie`. */
/** `ujednolic` zamienia każdy taki znak na spację, więc żadna fraza nie przejdzie przez granicę akapitu. */
var GRANICA = "\n";
function polacz(akapity) {
	const dokument = {
		tekst: "",
		poczatki: [],
		konce: [],
		slowo: [],
		akapity: []
	};
	const teksty = [];
	for (const [nr, akapit] of akapity.entries()) {
		const { tekst, poczatki, konce, slowo } = ujednolic(akapit);
		teksty.push(tekst);
		for (let i = 0; i < tekst.length; i++) {
			dokument.poczatki.push(poczatki[i]);
			dokument.konce.push(konce[i]);
			dokument.slowo.push(slowo[i]);
			dokument.akapity.push(nr);
		}
		dokument.poczatki.push(0);
		dokument.konce.push(0);
		dokument.slowo.push(false);
		dokument.akapity.push(nr);
	}
	dokument.tekst = teksty.join(GRANICA);
	return dokument;
}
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
/** Wzorce bez powtórzeń: fraza zapisana drugi raz, np. inną wielkością liter, nie liczy się jako różna. */
function rozneWzorce(frazy) {
	return [...new Map(frazy.map((f) => [kluczFrazy(f), f])).values()].map(wzorzec).filter((w) => w !== void 0);
}
/** Koniec dopasowania, które zaczyna się w `start`, albo -1. Bez nawrotów, więc czas jest liniowy. */
function dopasuj({ tekst, slowo }, { czesci, odSlowa, doSlowa }, start) {
	if (odSlowa && slowo[start - 1]) return -1;
	let i = start;
	for (const [nr, czesc] of czesci.entries()) {
		if (nr > 0) while (slowo[i]) i++;
		if (!tekst.startsWith(czesc, i)) return -1;
		i += czesc.length;
	}
	return doSlowa && slowo[i] ? -1 : i;
}
function znajdz(dokument, szukany, najwyzej = 1e400) {
	const wynik = [];
	const [pierwsza = ""] = szukany.czesci;
	let i = dokument.tekst.indexOf(pierwsza);
	while (i >= 0 && wynik.length < najwyzej) {
		const koniec = dopasuj(dokument, szukany, i);
		if (koniec > i) {
			const start = dokument.poczatki[i];
			wynik.push({
				akapit: dokument.akapity[i],
				start,
				dlugosc: dokument.konce[koniec - 1] - start
			});
		}
		i = dokument.tekst.indexOf(pierwsza, koniec > i ? koniec : i + 1);
	}
	return wynik;
}
/** Ile z tych wzorców występuje w dokumencie choć raz. */
var ileWystepuje = (dokument, wzorce) => wzorce.filter((w) => znajdz(dokument, w, 1).length > 0).length;
// src/szukanie.ts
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
var sprawdzDokument = (akapity, punkty) => szukajPunktow(polacz(akapity), punkty);
/** Jak `sprawdzDokument`, dla tekstu już połączonego. Wewnętrzne: index.ts tego nie eksportuje. */
function szukajPunktow(dokument, punkty) {
	return punkty.map(({ id, waga, frazy }) => {
		const polozenia = uporzadkuj(rozneWzorce(frazy).flatMap((w) => znajdz(dokument, w)));
		return {
			id,
			waga,
			stan: polozenia.length > 0 ? "jest" : "brak",
			polozenia
		};
	});
}
// src/rozpoznanie.ts
/**
* Rozpoznanie rodzaju dokumentu po frazach z list (W-18, ADR-011). Wynik zostaje na komputerze użytkownika.
* Komentarze dodane przez Redactę odfiltrowuje kod, który wywołuje silnik, tak jak przy `sprawdzDokument`.
*/
/** Progi są stałymi silnika, nie polami listy. */
var AKAPITY_TYTULU = 10;
var DLUGOSC_TYTULU = 200;
var MINIMUM_TRESCI = 3;
/** Numer („1.”, „§ 2”, „IV.”), odstępy i znaki przestankowe przed tytułem. Tekst jest już małymi literami. */
var PRZED_TYTULEM = /^(?:[^\p{L}]|[ivxlcdm]+(?=[.)]))*/u;
function zaczynaSieOd(akapit, wzorzec) {
	const { length } = PRZED_TYTULEM.exec(akapit.tekst)[0];
	for (let i = 0; i <= length; i++) if (dopasuj(akapit, wzorzec, i) > i) return true;
	return false;
}
/**
* `pewna`: fraza z tytułu zaczyna krótki akapit na początku dokumentu; przy kilku listach wygrywa wcześniejszy akapit,
* a ten sam akapit daje `mozliwa`. `mozliwa`: fraza z tytułu w innym miejscu albo 3 różne frazy z treści.
*/
function rozpoznajRodzaj(akapity, listy) {
	const zFrazami = listy.flatMap(({ id, rozpoznanie }) => rozpoznanie ? [{
		id,
		tytul: rozneWzorce(rozpoznanie.tytul),
		tresc: rozneWzorce(rozpoznanie.tresc)
	}] : []);
	let niepuste = 0;
	for (const oryginal of akapity) {
		if (niepuste === AKAPITY_TYTULU) break;
		const akapit = ujednolic(oryginal);
		const { length } = akapit.tekst.trim();
		if (length > 0) niepuste += 1;
		if (length === 0 || length > DLUGOSC_TYTULU) continue;
		const pasujace = zFrazami.filter((l) => l.tytul.some((w) => zaczynaSieOd(akapit, w))).map((l) => l.id);
		if (pasujace.length > 0) return {
			pewnosc: pasujace.length === 1 ? "pewna" : "mozliwa",
			listy: pasujace
		};
	}
	const dokument = polacz(akapity);
	const mozliwe = zFrazami.filter((l) => ileWystepuje(dokument, l.tytul) > 0 || ileWystepuje(dokument, l.tresc) >= MINIMUM_TRESCI).map((l) => l.id);
	return {
		pewnosc: mozliwe.length > 0 ? "mozliwa" : "brak",
		listy: mozliwe
	};
}
// src/przeglad.ts
/** Przegląd ogólny: sygnały i to, które punkty dotyczą dokumentu (W-18, W-19, ADR-011). */
/** Spełnione sygnały, zawsze z `zawsze` na początku. Liczą się różne frazy, a nie ich wystąpienia. */
var spelnioneSygnaly = (akapity, sygnaly) => sygnalyDokumentu(polacz(akapity), sygnaly);
function sygnalyDokumentu(dokument, sygnaly) {
	return ["zawsze", ...[
		"dane",
		"przetwarzanie",
		"ai"
	].filter((nazwa) => ileWystepuje(dokument, rozneWzorce(sygnaly[nazwa].frazy)) >= sygnaly[nazwa].minimum)];
}
/** Czy punkt, który dotyczy dokumentu, widać na ekranie. */
var czyPokazany = ({ rodzaj, stan }) => rodzaj === "informacja" ? stan === "brak" : stan === "jest";
/** `zastapione`: identyfikatory z pola `zastepuje` wybranej listy szczegółowej; nieznany nie ma skutku. */
function sprawdzOgolnie(akapity, lista, zastapione = []) {
	const dokument = polacz(akapity);
	const sygnaly = sygnalyDokumentu(dokument, lista.sygnaly);
	const punkty = lista.punkty.filter((p) => sygnaly.includes(p.sygnal) && !zastapione.includes(p.id));
	const dotyczace = szukajPunktow(dokument, punkty).map((w, i) => ({
		...w,
		rodzaj: punkty[i].rodzaj
	}));
	return {
		sygnaly,
		dotyczace,
		pokazane: dotyczace.filter(czyPokazany),
		doZapisu: dotyczace.filter((w) => w.rodzaj === "informacja" || w.stan === "jest")
	};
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
export { akapityZTekstu, czyPokazany, rozpoznajRodzaj, skrotDokumentu, spelnioneSygnaly, sprawdzDokument, sprawdzOgolnie };
