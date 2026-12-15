'use strict';
/*
 * "Kell neked útnyilvántartás?" (kell-nekem-utnyilvantartas.html): three questions, one answer.
 * The answers follow kinek-kotelezo-az-utnyilvantartas.html. Nothing is stored or sent.
 */
(() => {
  const form = document.getElementById('quiz');
  if (!form) return;
  const out = document.getElementById('quiz-result');
  const pick = (name) => form.querySelector(`input[name="${name}"]:checked`)?.value;
  const A = {
    company: ['Céges autó: km-térítés nem jár, de a napló kell.', 'Az útnyilvántartás az üzleti arányt igazolja, például a lízing áfájához.', 'ceges-auto-utnyilvantartas', 'Útnyilvántartás céges autóhoz'],
    commute: ['Csak munkába jársz: ez nem kiküldetés.', 'A munkáltatód legfeljebb 30 Ft/km-t adhat adómentesen, a munkában töltött napokra.', 'munkaba-jaras', 'Munkába járás saját autóval'],
    flat: ['Átalányadó vagy KATA mellett az szja miatt nem kell.', 'Az autó költségét nem számolod el külön, így km-térítés sem jár mellé.', 'atalanyado-auto-elszamolas', 'Átalányadó és autó'],
    ev: ['Egyéni vállalkozóként: kell, ha tételesen számolsz el.', 'Helyette választhatod a havi 500 km-es átalányt is, napló nélkül, de csak egész évre.', 'utnyilvantarto-egyeni-vallalkozoknak', 'Útnyilvántartó egyéni vállalkozóknak'],
    employee: ['Alkalmazottként: kiküldetési rendelvénnyel kapsz térítést.', 'A NAV füzete külön naplót nem ír elő mellé, de a rendelvényre minden út célja, útvonala és km-e kell. Havonta ez a legtöbb munka.', 'km-penz-munkavallalo', 'Km-pénz munkavállalóként'],
    owner: ['Kft.-tagként vagy ügyvezetőként: rendelvénnyel téríthet a céged.', 'Munkaviszony sem kell hozzá. Külön napló nem kötelező, de a rendelvényre minden út adata kell.', 'kft-tulajdonos-sajat-auto', 'Kft. tulajdonos saját autója'],
  };
  function answer() {
    const car = pick('car');
    const trips = pick('trips');
    const role = pick('role');
    if (!car || !trips || !role) return null;
    if (car === 'company') return A.company;
    if (trips === 'commute') return A.commute;
    return A[role];
  }
  function paint() {
    const a = answer();
    if (!a) {
      out.hidden = true;
      return;
    }
    out.hidden = false;
    out.querySelector('h2').textContent = a[0];
    out.querySelector('p').textContent = a[1];
    const link = out.querySelector('a.quiz-more');
    link.href = a[2];
    link.textContent = `Részletek: ${a[3]}`;
  }
  form.addEventListener('change', paint);
  form.addEventListener('submit', (e) => e.preventDefault());
  paint();
})();
