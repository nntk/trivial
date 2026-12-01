import type { LocalizedTextMap } from '../types';

export interface HypothesisDropCase {
  id: string;
  hypothesisLabel: LocalizedTextMap;
  prompt: LocalizedTextMap;
  options: Array<{
    id: string;
    text: LocalizedTextMap;
    isCorrect: boolean;
    explanation: LocalizedTextMap;
  }>;
}

export interface CounterexampleDrill {
  id: string;
  courseId: string;
  cardId: string;
  chapterRef: string;
  theoremTitle: LocalizedTextMap;
  theoremStatement: LocalizedTextMap;
  hypotheses: HypothesisDropCase[];
}

export const COUNTEREXAMPLE_DRILLS: CounterexampleDrill[] = [
  // ======================== ANALYSIS 1 ========================
  {
    id: 'ce_ana_ivt',
    courseId: 'trivial_analysis1_v1',
    cardId: 'ana_thm_ivt',
    chapterRef: 'Ch. 5',
    theoremTitle: {
      de: 'Zwischenwertsatz (ZWS)',
      en: 'Intermediate Value Theorem (IVT)',
      fr: 'Théorème des valeurs intermédiaires (TVI)',
      it: 'Teorema dei valori intermedi (TVI)'
    },
    theoremStatement: {
      de: 'Ist $f : [a; b] \\to \\mathbb{R}$ stetig auf dem Intervall $[a; b]$ mit $f(a) < 0 < f(b)$, so existiert $c \\in (a; b)$ mit $f(c) = 0$.',
      en: 'If $f : [a; b] \\to \\mathbb{R}$ is continuous on the interval $[a; b]$ with $f(a) < 0 < f(b)$, then $\\exists c \\in (a; b)$ with $f(c) = 0$.',
      fr: 'Si $f : [a; b] \\to \\mathbb{R}$ est continue sur $[a; b]$ avec $f(a) < 0 < f(b)$, alors $\\exists c \\in (a; b)$ tel que $f(c) = 0$.',
      it: 'Se $f : [a; b] \\to \\mathbb{R}$ è continua sull\'intervallo $[a; b]$ con $f(a) < 0 < f(b)$, allora esiste $c \\in (a; b)$ tale che $f(c) = 0$.'
    },
    hypotheses: [
      {
        id: 'cont',
        hypothesisLabel: { de: '$f$ stetig', en: '$f$ continuous', fr: '$f$ continue', it: '$f$ continua' },
        prompt: {
          de: 'Ohne Stetigkeit: Welches Gegenbeispiel auf $[-1; 1]$ hat $f(-1) < 0 < f(1)$, aber keine Nullstelle?',
          en: 'Without continuity: which counterexample on $[-1; 1]$ has $f(-1) < 0 < f(1)$ yet no root?',
          fr: 'Sans continuité : quel contre-exemple sur $[-1; 1]$ vérifie $f(-1) < 0 < f(1)$ sans racine ?',
          it: 'Senza continuità: quale controesempio su $[-1; 1]$ verifica $f(-1) < 0 < f(1)$ ma non ha alcuno zero?'
        },
        options: [
          {
            id: 'a',
            text: { de: '$f(x) = -1$ für $x < 0$, $f(x) = 1$ für $x \\ge 0$', en: '$f(x) = -1$ for $x < 0$, $f(x) = 1$ for $x \\ge 0$', fr: '$f(x) = -1$ si $x < 0$, $f(x) = 1$ si $x \\ge 0$', it: '$f(x) = -1$ per $x < 0$, $f(x) = 1$ per $x \\ge 0$' },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Der Sprung bei $x = 0$ überspringt den Wert $0$ komplett.',
              en: 'Correct! The jump discontinuity at $x = 0$ skips right over $0$.',
              fr: 'Exact ! Le saut en $x = 0$ saute par-dessus la valeur $0$.',
              it: 'Esatto! La discontinuità di salto in $x = 0$ salta completamente il valore $0$.'
            }
          },
          {
            id: 'b',
            text: { de: '$f(x) = x^3$', en: '$f(x) = x^3$', fr: '$f(x) = x^3$', it: '$f(x) = x^3$' },
            isCorrect: false,
            explanation: {
              de: '$f(x) = x^3$ ist stetig und hat die Nullstelle $c = 0$.',
              en: '$f(x) = x^3$ is continuous and has root $c = 0$.',
              fr: '$f(x) = x^3$ est continue et s\'annule en $0$.',
              it: '$f(x) = x^3$ è continua e si annulla in $c = 0$.'
            }
          },
          {
            id: 'c',
            text: { de: '$f(x) = x^2 + 1$', en: '$f(x) = x^2 + 1$', fr: '$f(x) = x^2 + 1$', it: '$f(x) = x^2 + 1$' },
            isCorrect: false,
            explanation: {
              de: 'Hier ist $f(-1) = 2 > 0$, also ist $f(-1) < 0$ gar nicht erfüllt.',
              en: 'Here $f(-1) = 2 > 0$, so $f(-1) < 0$ fails.',
              fr: 'Ici $f(-1) = 2 > 0$, donc $f(-1) < 0$ n\'est pas satisfait.',
              it: 'Qui $f(-1) = 2 > 0$, quindi $f(-1) < 0$ non è soddisfatta.'
            }
          }
        ]
      },
      {
        id: 'domain',
        hypothesisLabel: { de: 'Definitionsbereich ist Intervall $[a; b]$', en: 'Domain is an interval $[a; b]$', fr: 'Domaine connexe $[a; b]$', it: 'Il dominio è un intervallo $[a; b]$' },
        prompt: {
          de: 'Ohne zusammenhängendes Intervall (z.B. $D = \\mathbb{R} \\setminus \\{0\\}$): Welches stetige $f : D \\to \\mathbb{R}$ wechselt das Vorzeichen ohne Nullstelle?',
          en: 'Without a connected interval (e.g., $D = \\mathbb{R} \\setminus \\{0\\}$): which continuous $f : D \\to \\mathbb{R}$ changes sign with no root?',
          fr: 'Sans intervalle connexe ($D = \\mathbb{R} \\setminus \\{0\\}$) : quelle fonction continue change de signe sans s\'annuler ?',
          it: 'Senza un intervallo connesso (es. $D = \\mathbb{R} \\setminus \\{0\\}$): quale funzione continua $f : D \\to \\mathbb{R}$ cambia segno senza annullarsi?'
        },
        options: [
          {
            id: 'a',
            text: { de: '$f(x) = 1/x$ auf $[-1; 0) \\cup (0; 1]$', en: '$f(x) = 1/x$ on $[-1; 0) \\cup (0; 1]$', fr: '$f(x) = 1/x$ sur $[-1; 0) \\cup (0; 1]$', it: '$f(x) = 1/x$ su $[-1; 0) \\cup (0; 1]$' },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $f(-1) = -1 < 0 < 1 = f(1)$, $f$ ist stetig auf $D$, aber $1/x \\ne 0$ überall.',
              en: 'Correct! $f(-1) = -1 < 0 < 1 = f(1)$ and $f$ is continuous on $D$, yet $1/x \\ne 0$ everywhere.',
              fr: 'Exact ! $f(-1) = -1 < 0 < 1 = f(1)$ et $1/x$ ne s\'annule jamais.',
              it: 'Esatto! $f(-1) = -1 < 0 < 1 = f(1)$ e $f$ è continua su $D$, ma $1/x \\ne 0$ ovunque.'
            }
          },
          {
            id: 'b',
            text: { de: '$f(x) = x$ auf $[-1; 1]$', en: '$f(x) = x$ on $[-1; 1]$', fr: '$f(x) = x$ sur $[-1; 1]$', it: '$f(x) = x$ su $[-1; 1]$' },
            isCorrect: false,
            explanation: {
              de: 'Der Definitionsbereich $[-1; 1]$ ist ein Intervall und $x = 0$ ist Nullstelle.',
              en: '$[-1; 1]$ is an interval and $x = 0$ is a root.',
              fr: '$[-1; 1]$ est un intervalle et $0$ est une racine.',
              it: 'Il dominio $[-1; 1]$ è un intervallo e $x = 0$ è uno zero.'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_ana_evt',
    courseId: 'trivial_analysis1_v1',
    cardId: 'ana_thm_max',
    chapterRef: 'Ch. 5',
    theoremTitle: {
      de: 'Satz vom Minimum und Maximum',
      en: 'Extreme Value Theorem (EVT)',
      fr: 'Théorème des bornes atteintes',
      it: 'Teorema di Weierstrass'
    },
    theoremStatement: {
      de: 'Jede stetige Funktion $f : [a; b] \\to \\mathbb{R}$ auf einem kompakten (abgeschlossenen & beschränkten) Intervall $[a; b]$ nimmt ihr Maximum und Minimum an.',
      en: 'Every continuous $f : [a; b] \\to \\mathbb{R}$ on a compact (closed & bounded) interval $[a; b]$ attains its maximum and minimum.',
      fr: 'Toute fonction continue $f : [a; b] \\to \\mathbb{R}$ sur un compact $[a; b]$ atteint son maximum et son minimum.',
      it: 'Ogni funzione continua $f : [a; b] \\to \\mathbb{R}$ su un intervallo compatto (chiuso e limitato) $[a; b]$ assume il proprio massimo e il proprio minimo.'
    },
    hypotheses: [
      {
        id: 'closed',
        hypothesisLabel: { de: 'abgeschlossen', en: 'closed', fr: 'fermé', it: 'chiuso' },
        prompt: {
          de: 'Lassen wir Abgeschlossenheit weg (offenes Intervall $(0; 1)$): Welche stetige Funktion nimmt kein Maximum an?',
          en: 'Drop closedness (open interval $(0; 1)$): which continuous function fails to attain a maximum?',
          fr: 'Sans fermeture (sur $(0; 1)$) : quelle fonction continue n\'atteint pas son maximum ?',
          it: 'Eliminando la chiusura (intervallo aperto $(0; 1)$): quale funzione continua non assume massimo?'
        },
        options: [
          {
            id: 'a',
            text: { de: '$f(x) = x$ (oder $1/x$) auf $(0; 1)$', en: '$f(x) = x$ (or $1/x$) on $(0; 1)$', fr: '$f(x) = x$ (ou $1/x$) sur $(0; 1)$', it: '$f(x) = x$ (oppure $1/x$) su $(0; 1)$' },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $\\sup_{(0;1)} x = 1$ wird auf $(0; 1)$ nie angenommen, und $1/x$ ist sogar unbeschränkt.',
              en: 'Correct! $\\sup_{(0;1)} x = 1$ is never attained on $(0; 1)$, and $1/x$ is unbounded.',
              fr: 'Exact ! $\\sup_{(0;1)} x = 1$ n\'est jamais atteint sur $(0; 1)$.',
              it: 'Esatto! $\\sup_{(0;1)} x = 1$ non viene mai assunto su $(0; 1)$, e $1/x$ è addirittura illimitata.'
            }
          },
          {
            id: 'b',
            text: { de: '$f(x) = -(x - 1/2)^2$ auf $(0; 1)$', en: '$f(x) = -(x - 1/2)^2$ on $(0; 1)$', fr: '$f(x) = -(x - 1/2)^2$ sur $(0; 1)$', it: '$f(x) = -(x - 1/2)^2$ su $(0; 1)$' },
            isCorrect: false,
            explanation: {
              de: 'Diese Funktion nimmt ihr Maximum $0$ im Inneren bei $x = 1/2$ an!',
              en: 'This attains its maximum $0$ in the interior at $x = 1/2$!',
              fr: 'Elle atteint son maximum $0$ en $x = 1/2$ !',
              it: 'Questa funzione assume il suo massimo $0$ nel punto interno $x = 1/2$!'
            }
          }
        ]
      },
      {
        id: 'bounded',
        hypothesisLabel: { de: 'beschränkt', en: 'bounded', fr: 'borné', it: 'limitato' },
        prompt: {
          de: 'Lassen wir Beschränktheit weg (abgeschlossen $[0; \\infty)$): Welche stetige Funktion nimmt kein Maximum an?',
          en: 'Drop boundedness (closed $[0; \\infty)$): which continuous function fails to attain a maximum?',
          fr: 'Sans caractère borné (sur $[0; \\infty)$) : quelle fonction continue n\'atteint pas de maximum ?',
          it: 'Eliminando la limitatezza (intervallo chiuso $[0; \\infty)$): quale funzione continua non assume massimo?'
        },
        options: [
          {
            id: 'a',
            text: { de: '$f(x) = \\frac{x}{1 + x}$ auf $[0; \\infty)$', en: '$f(x) = \\frac{x}{1 + x}$ on $[0; \\infty)$', fr: '$f(x) = \\frac{x}{1 + x}$ sur $[0; \\infty)$', it: '$f(x) = \\frac{x}{1 + x}$ su $[0; \\infty)$' },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Sogar *beschränkt* mit $\\sup = 1$, aber $f(x) < 1$ für alle $x \\ge 0$ — kein Maximum!',
              en: 'Correct! Even *bounded* with $\\sup = 1$, yet $f(x) < 1$ for all $x \\ge 0$ — no maximum!',
              fr: 'Exact ! Même bornée par $1$, elle n\'atteint jamais $1$.',
              it: 'Esatto! È persino *limitata* con $\\sup = 1$, ma $f(x) < 1$ per ogni $x \\ge 0$ — nessun massimo!'
            }
          },
          {
            id: 'b',
            text: { de: '$f(x) = e^{-x}$ auf $[0; \\infty)$', en: '$f(x) = e^{-x}$ on $[0; \\infty)$', fr: '$f(x) = e^{-x}$ sur $[0; \\infty)$', it: '$f(x) = e^{-x}$ su $[0; \\infty)$' },
            isCorrect: false,
            explanation: {
              de: '$e^{-x}$ nimmt ihr Maximum $1$ bei $x = 0$ an (nur kein Minimum).',
              en: '$e^{-x}$ attains its maximum $1$ at $x = 0$ (only misses its minimum).',
              fr: '$e^{-x}$ atteint son maximum $1$ en $x = 0$.',
              it: '$e^{-x}$ assume il suo massimo $1$ in $x = 0$ (non assume solo il minimo).'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_ana_mvt',
    courseId: 'trivial_analysis1_v1',
    cardId: 'ana_thm_rolle',
    chapterRef: 'Ch. 7',
    theoremTitle: {
      de: 'Satz von Rolle / Mittelwertsatz',
      en: "Rolle's Theorem / Mean Value Theorem",
      fr: 'Théorème de Rolle / TAF',
      it: 'Teorema di Rolle / Teorema del valor medio'
    },
    theoremStatement: {
      de: 'Sei $f : [a; b] \\to \\mathbb{R}$ stetig auf $[a; b]$, differenzierbar auf $(a; b)$ und $f(a) = f(b)$. Dann existiert $\\xi \\in (a; b)$ mit $f\'(\\xi) = 0$.',
      en: 'If $f : [a; b] \\to \\mathbb{R}$ is continuous on $[a; b]$, differentiable on $(a; b)$, and $f(a) = f(b)$, then $\\exists \\xi \\in (a; b)$ with $f\'(\\xi) = 0$.',
      fr: 'Si $f$ est continue sur $[a; b]$, dérivable sur $(a; b)$ et $f(a) = f(b)$, alors $\\exists \\xi \\in (a; b)$ tel que $f\'(\\xi) = 0$.',
      it: 'Sia $f : [a; b] \\to \\mathbb{R}$ continua su $[a; b]$, derivabile su $(a; b)$ e con $f(a) = f(b)$. Allora esiste $\\xi \\in (a; b)$ tale che $f\'(\\xi) = 0$.'
    },
    hypotheses: [
      {
        id: 'diff',
        hypothesisLabel: { de: 'differenzierbar auf $(a; b)$', en: 'differentiable on $(a; b)$', fr: 'dérivable sur $(a; b)$', it: 'derivabile su $(a; b)$' },
        prompt: {
          de: 'Ohne Differenzierbarkeit in einem inneren Punkt: Welches stetige $f$ auf $[-1; 1]$ hat $f(-1) = f(1)$, aber nirgends $f\'(\\xi) = 0$?',
          en: 'Without differentiability at one interior point: which continuous $f$ on $[-1; 1]$ has $f(-1) = f(1)$ yet nowhere $f\'(\\xi) = 0$?',
          fr: 'Sans dérivabilité en un point intérieur : quelle fonction continue sur $[-1; 1]$ vérifie $f(-1)=f(1)$ sans $f\'(\\xi)=0$ ?',
          it: 'Senza derivabilità in un punto interno: quale funzione continua $f$ su $[-1; 1]$ verifica $f(-1) = f(1)$ senza che vi sia alcun $\\xi$ con $f\'(\\xi) = 0$?'
        },
        options: [
          {
            id: 'a',
            text: { de: '$f(x) = |x|$ auf $[-1; 1]$', en: '$f(x) = |x|$ on $[-1; 1]$', fr: '$f(x) = |x|$ sur $[-1; 1]$', it: '$f(x) = |x|$ su $[-1; 1]$' },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $f(-1) = f(1) = 1$, aber $f\'(x) = \\pm 1 \\ne 0$ für $x \\ne 0$, und bei $x = 0$ hat $|x|$ einen Knick.',
              en: 'Correct! $f(-1) = f(1) = 1$, $f\'(x) = \\pm 1 \\ne 0$ for $x \\ne 0$, and $|x|$ is not differentiable at $0$.',
              fr: 'Exact ! $f\'(x) = \\pm 1 \\ne 0$ pour $x \\ne 0$, et $|x|$ n\'est pas dérivable en $0$.',
              it: 'Esatto! $f(-1) = f(1) = 1$, $f\'(x) = \\pm 1 \\ne 0$ per $x \\ne 0$, e $|x|$ non è derivabile in $x = 0$ (punto angoloso).'
            }
          },
          {
            id: 'b',
            text: { de: '$f(x) = x^2$ auf $[-1; 1]$', en: '$f(x) = x^2$ on $[-1; 1]$', fr: '$f(x) = x^2$ sur $[-1; 1]$', it: '$f(x) = x^2$ su $[-1; 1]$' },
            isCorrect: false,
            explanation: {
              de: '$x^2$ ist überall differenzierbar und hat $f\'(0) = 0$.',
              en: '$x^2$ is differentiable everywhere and satisfies $f\'(0) = 0$.',
              fr: '$x^2$ est dérivable partout avec $f\'(0) = 0$.',
              it: '$x^2$ è derivabile ovunque e soddisfa $f\'(0) = 0$.'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_ana_unif',
    courseId: 'trivial_analysis1_v1',
    cardId: 'ana_thm_unif_lim',
    chapterRef: 'Ch. 5',
    theoremTitle: {
      de: 'Stetigkeit des gleichmässigen Grenzwerts',
      en: 'Continuity of Uniform Limits',
      fr: 'Continuité de la limite uniforme',
      it: 'Continuità del limite uniforme'
    },
    theoremStatement: {
      de: 'Konvergiert eine Folge stetiger Funktionen $f_n : [a; b] \\to \\mathbb{R}$ gleichmässig gegen $f$, so ist $f$ stetig.',
      en: 'If continuous functions $f_n : [a; b] \\to \\mathbb{R}$ converge uniformly to $f$, then $f$ is continuous.',
      fr: 'Si des fonctions continues $f_n : [a; b] \\to \\mathbb{R}$ convergent uniformément vers $f$, alors $f$ est continue.',
      it: 'Se una successione di funzioni continue $f_n : [a; b] \\to \\mathbb{R}$ converge uniformemente a $f$, allora $f$ è continua.'
    },
    hypotheses: [
      {
        id: 'uniform',
        hypothesisLabel: { de: 'gleichmässige Konvergenz', en: 'uniform convergence', fr: 'convergence uniforme', it: 'convergenza uniforme' },
        prompt: {
          de: 'Ersetzen wir gleichmässige durch punktweise Konvergenz: Welche Folge stetiger Funktionen auf $[0; 1]$ hat einen unstetigen Grenzwert?',
          en: 'Replace uniform with pointwise convergence: which sequence of continuous functions on $[0; 1]$ has a discontinuous limit?',
          fr: 'En remplaçant uniforme par simple : quelle suite de fonctions continues sur $[0; 1]$ a une limite discontinue ?',
          it: 'Sostituendo la convergenza uniforme con la convergenza puntuale: quale successione di funzioni continue su $[0; 1]$ ha limite discontinuo?'
        },
        options: [
          {
            id: 'a',
            text: { de: '$f_n(x) = x^n$ auf $[0; 1]$', en: '$f_n(x) = x^n$ on $[0; 1]$', fr: '$f_n(x) = x^n$ sur $[0; 1]$', it: '$f_n(x) = x^n$ su $[0; 1]$' },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $x^n \\to 0$ für $x \\in [0; 1)$ und $1^n = 1$, also hat der Grenzwert einen Sprung bei $x = 1$.',
              en: 'Correct! $x^n \\to 0$ on $[0; 1)$ and $1^n = 1$, giving a jump discontinuity at $x = 1$.',
              fr: 'Exact ! $x^n \\to 0$ sur $[0; 1)$ et $1$ en $1$, d\'où une discontinuité en $1$.',
              it: 'Esatto! $x^n \\to 0$ su $[0; 1)$ e $1^n = 1$, producendo una discontinuità di salto in $x = 1$.'
            }
          },
          {
            id: 'b',
            text: { de: '$f_n(x) = x / n$ auf $[0; 1]$', en: '$f_n(x) = x / n$ on $[0; 1]$', fr: '$f_n(x) = x / n$ sur $[0; 1]$', it: '$f_n(x) = x / n$ su $[0; 1]$' },
            isCorrect: false,
            explanation: {
              de: '$\\sup_{[0;1]} |x/n| = 1/n \\to 0$, also konvergiert $x/n$ sogar gleichmässig gegen $0$!',
              en: '$\\sup_{[0;1]} |x/n| = 1/n \\to 0$, so $x/n$ actually converges uniformly to $0$!',
              fr: '$x/n$ converge uniformément vers $0$ !',
              it: '$\\sup_{[0;1]} |x/n| = 1/n \\to 0$, quindi $x/n$ converge effettivamente in modo uniforme a $0$!'
            }
          }
        ]
      }
    ]
  },

  // ======================== LINEARE ALGEBRA I ========================
  {
    id: 'ce_la_diag',
    courseId: 'trivial_linalg1_v1',
    cardId: 'la_thm_diag_eig',
    chapterRef: 'Ch. 4',
    theoremTitle: {
      de: 'Diagonalisierbarkeit über $\\mathbb{C}$',
      en: 'Diagonalizability Criterion',
      fr: 'Critère de diagonalisabilité',
      it: 'Criterio di diagonalizzabilità'
    },
    theoremStatement: {
      de: 'Zerfällt $P_A(T)$ in Linearfaktoren und gilt $\\dim(E_\\lambda) = m_a(\\lambda)$ für jeden Eigenwert $\\lambda$, so ist $A$ diagonalisierbar.',
      en: 'If $P_A(T)$ splits into linear factors and $\\dim(E_\\lambda) = m_a(\\lambda)$ for every eigenvalue $\\lambda$, then $A$ is diagonalizable.',
      fr: 'Si $P_A(T)$ est scindé et $\\dim(E_\\lambda) = m_a(\\lambda)$ pour chaque valeur propre, alors $A$ est diagonalisable.',
      it: 'Se $P_A(T)$ si spezza in fattori lineari e $\\dim(E_\\lambda) = m_a(\\lambda)$ per ogni autovalore $\\lambda$, allora $A$ è diagonalizzabile.'
    },
    hypotheses: [
      {
        id: 'geom_eq_alg',
        hypothesisLabel: { de: '$\\dim(E_\\lambda) = m_a(\\lambda)$', en: '$\\dim(E_\\lambda) = m_a(\\lambda)$', fr: '$\\dim(E_\\lambda) = m_a(\\lambda)$', it: '$\\dim(E_\\lambda) = m_a(\\lambda)$' },
        prompt: {
          de: 'Lassen wir $\\dim(E_\\lambda) = m_a(\\lambda)$ weg (nur zerfallendes $P_A$): Welche Matrix in $\\mathrm{M}_2(\\mathbb{C})$ ist NICHT diagonalisierbar?',
          en: 'Drop $\\dim(E_\\lambda) = m_a(\\lambda)$ (keeping splitting $P_A$): which matrix in $\\mathrm{M}_2(\\mathbb{C})$ is NOT diagonalizable?',
          fr: 'Sans $\\dim(E_\\lambda) = m_a(\\lambda)$ : quelle matrice de $\\mathrm{M}_2(\\mathbb{C})$ n\'est PAS diagonalisable ?',
          it: 'Eliminando $\\dim(E_\\lambda) = m_a(\\lambda)$ (mantenendo $P_A$ spezzato): quale matrice in $\\mathrm{M}_2(\\mathbb{C})$ NON è diagonalizzabile?'
        },
        options: [
          {
            id: 'a',
            text: { de: 'Jordan-Block $A = \\begin{pmatrix} 1 & 1 \\\\ 0 & 1 \\end{pmatrix}$', en: 'Jordan block $A = \\begin{pmatrix} 1 & 1 \\\\ 0 & 1 \\end{pmatrix}$', fr: 'Bloc de Jordan $A = \\begin{pmatrix} 1 & 1 \\\\ 0 & 1 \\end{pmatrix}$', it: 'Blocco di Jordan $A = \\begin{pmatrix} 1 & 1 \\\\ 0 & 1 \\end{pmatrix}$' },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $P_A(T) = (T - 1)^2$ zerfällt, aber $\\dim(E_1) = 1 < 2 = m_a(1)$.',
              en: 'Correct! $P_A(T) = (T - 1)^2$ splits, yet $\\dim(E_1) = 1 < 2 = m_a(1)$.',
              fr: 'Exact ! $P_A(T) = (T-1)^2$ est scindé mais $\\dim(E_1) = 1 < 2$.',
              it: 'Esatto! $P_A(T) = (T - 1)^2$ si spezza in fattori lineari, ma $\\dim(E_1) = 1 < 2 = m_a(1)$.'
            }
          },
          {
            id: 'b',
            text: { de: '$A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$', en: '$A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$', fr: '$A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$', it: '$A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$' },
            isCorrect: false,
            explanation: {
              de: 'Diese Matrix hat zwei verschiedene Eigenwerte $1$ und $3$, ist also diagonalisierbar!',
              en: 'This matrix has two distinct eigenvalues $1$ and $3$, so it is diagonalizable!',
              fr: 'Elle a deux valeurs propres distinctes $1$ et $3$, donc elle est diagonalisable !',
              it: 'Questa matrice ha due autovalori distinti $1$ e $3$, quindi è diagonalizzabile!'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_la_onesided',
    courseId: 'trivial_linalg1_v1',
    cardId: 'la_thm_bij_crit',
    chapterRef: 'Ch. 2b',
    theoremTitle: {
      de: 'Einseitiges Inverses $f \\circ g = \\mathrm{id} \\implies g \\circ f = \\mathrm{id}$',
      en: 'One-Sided Inverse $f \\circ g = \\mathrm{id} \\implies g \\circ f = \\mathrm{id}$',
      fr: 'Inverse à sens unique $f \\circ g = \\mathrm{id} \\implies g \\circ f = \\mathrm{id}$',
      it: 'Inversa unilatera $f \\circ g = \\mathrm{id} \\implies g \\circ f = \\mathrm{id}$'
    },
    theoremStatement: {
      de: 'Auf einem endlichdimensionalen Vektorraum $V$ ist ein Endomorphismus $f : V \\to V$ injektiv $\\iff$ surjektiv $\\iff$ bijektiv.',
      en: 'On a finite-dimensional vector space $V$, an endomorphism $f : V \\to V$ is injective $\\iff$ surjective $\\iff$ bijective.',
      fr: 'En dimension finie, un endomorphisme $f : V \\to V$ est injectif $\\iff$ surjectif $\\iff$ bijectif.',
      it: 'Su uno spazio vettoriale $V$ di dimensione finita, un endomorfismo $f : V \\to V$ è iniettivo $\\iff$ suriettivo $\\iff$ biiettivo.'
    },
    hypotheses: [
      {
        id: 'findim',
        hypothesisLabel: { de: '$\\dim(V) < \\infty$', en: '$\\dim(V) < \\infty$', fr: '$\\dim(V) < \\infty$', it: '$\\dim(V) < \\infty$' },
        prompt: {
          de: 'Ohne endliche Dimension (auf $V = K[T]$): Welche lineare Abbildung ist injektiv, aber NICHT surjektiv?',
          en: 'Without finite dimension (on $V = K[T]$): which linear map is injective yet NOT surjective?',
          fr: 'Sans dimension finie (sur $V = K[T]$) : quelle application linéaire est injective mais NON surjective ?',
          it: 'Senza dimensione finita (su $V = K[T]$): quale applicazione lineare è iniettiva ma NON suriettiva?'
        },
        options: [
          {
            id: 'a',
            text: { de: 'Rechtsshift $f(p(T)) = T \\cdot p(T)$ auf $K[T]$', en: 'Right shift $f(p(T)) = T \\cdot p(T)$ on $K[T]$', fr: 'Décalage $f(p(T)) = T \\cdot p(T)$ sur $K[T]$', it: 'Scorrimento a destra $f(p(T)) = T \\cdot p(T)$ su $K[T]$' },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $\\ker(f) = \\{0\\}$ (injektiv), aber das konstante Polynom $1$ liegt nicht in $\\operatorname{im}(f)$!',
              en: 'Correct! $\\ker(f) = \\{0\\}$ (injective), yet the constant polynomial $1 \\notin \\operatorname{im}(f)$!',
              fr: 'Exact ! $\\ker(f) = \\{0\\}$ mais $1 \\notin \\operatorname{im}(f)$ !',
              it: 'Esatto! $\\ker(f) = \\{0\\}$ (iniettiva), ma il polinomio costante $1 \\notin \\operatorname{im}(f)$!'
            }
          },
          {
            id: 'b',
            text: { de: 'Identität $f(p) = p$ auf $K[T]$', en: 'Identity $f(p) = p$ on $K[T]$', fr: 'Identité $f(p) = p$ sur $K[T]$', it: 'Identità $f(p) = p$ su $K[T]$' },
            isCorrect: false,
            explanation: {
              de: 'Die Identität ist natürlich bijektiv.',
              en: 'The identity is obviously bijective.',
              fr: 'L\'identité est bien sûr bijective.',
              it: 'L\'identità è ovviamente biiettiva.'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_la_skew',
    courseId: 'trivial_linalg1_v1',
    cardId: 'la_thm_det_mult',
    chapterRef: 'Ch. 3',
    theoremTitle: {
      de: 'Determinante schiefsymmetrischer Matrizen ($A^t = -A$)',
      en: 'Determinant of Skew-Symmetric Matrices ($A^t = -A$)',
      fr: 'Déterminant d\'une matrice antisymétrique ($A^t = -A$)',
      it: 'Determinante di matrici antisimmetriche ($A^t = -A$)'
    },
    theoremStatement: {
      de: 'Für jede schiefsymmetrische Matrix $A \\in \\mathrm{M}_n(K)$ mit ungeradem $n$ und $\\operatorname{char}(K) \\ne 2$ gilt $\\det(A) = 0$.',
      en: 'For every skew-symmetric $A \\in \\mathrm{M}_n(K)$ with odd $n$ and $\\operatorname{char}(K) \\ne 2$, $\\det(A) = 0$.',
      fr: 'Pour toute matrice antisymétrique $A \\in \\mathrm{M}_n(K)$ d\'ordre impair et $\\operatorname{char}(K) \\ne 2$, $\\det(A) = 0$.',
      it: 'Per ogni matrice antisimmetrica $A \\in \\mathrm{M}_n(K)$ con $n$ dispari e $\\operatorname{char}(K) \\ne 2$, vale $\\det(A) = 0$.'
    },
    hypotheses: [
      {
        id: 'odd',
        hypothesisLabel: { de: '$n$ ungerade', en: '$n$ odd', fr: '$n$ impair', it: '$n$ dispari' },
        prompt: {
          de: 'Lassen wir "$n$ ungerade" weg ($n = 2$): Welche reelle schiefsymmetrische Matrix hat $\\det(A) \\ne 0$?',
          en: 'Drop "$n$ odd" ($n = 2$): which real skew-symmetric matrix has $\\det(A) \\ne 0$?',
          fr: 'Sans "$n$ impair" ($n = 2$) : quelle matrice antisymétrique réelle a $\\det(A) \\ne 0$ ?',
          it: 'Eliminando "$n$ dispari" ($n = 2$): quale matrice antisimmetrica reale ha $\\det(A) \\ne 0$?'
        },
        options: [
          {
            id: 'a',
            text: { de: '$A = \\begin{pmatrix} 0 & -1 \\\\ 1 & 0 \\end{pmatrix}$ ($\\det(A) = 1$)', en: '$A = \\begin{pmatrix} 0 & -1 \\\\ 1 & 0 \\end{pmatrix}$ ($\\det(A) = 1$)', fr: '$A = \\begin{pmatrix} 0 & -1 \\\\ 1 & 0 \\end{pmatrix}$ ($\\det(A) = 1$)', it: '$A = \\begin{pmatrix} 0 & -1 \\\\ 1 & 0 \\end{pmatrix}$ ($\\det(A) = 1$)' },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Für gerades $n$ ist $(-1)^n = +1$, sodass $\\det(A) = \\det(A)$ keine Einschränkung liefert.',
              en: 'Correct! For even $n$, $(-1)^n = +1$, so $\\det(A) = \\det(A)$ imposes no restriction.',
              fr: 'Exact ! Pour $n$ pair, $(-1)^n = +1$ ne force pas $\\det(A) = 0$.',
              it: 'Esatto! Per $n$ pari si ha $(-1)^n = +1$, quindi $\\det(A) = \\det(A)$ non impone alcuna restrizione.'
            }
          },
          {
            id: 'b',
            text: { de: '$A = \\begin{pmatrix} 1 & 0 \\\\ 0 & 1 \\end{pmatrix}$', en: '$A = \\begin{pmatrix} 1 & 0 \\\\ 0 & 1 \\end{pmatrix}$', fr: '$A = \\begin{pmatrix} 1 & 0 \\\\ 0 & 1 \\end{pmatrix}$', it: '$A = \\begin{pmatrix} 1 & 0 \\\\ 0 & 1 \\end{pmatrix}$' },
            isCorrect: false,
            explanation: {
              de: '$E_2$ ist symmetrisch ($E_2^t = E_2$), nicht schiefsymmetrisch!',
              en: '$E_2$ is symmetric ($E_2^t = E_2$), not skew-symmetric!',
              fr: '$E_2$ est symétrique, pas antisymétrique !',
              it: '$E_2$ è simmetrica ($E_2^t = E_2$), non antisimmetrica!'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_la_ring',
    courseId: 'trivial_linalg1_v1',
    cardId: 'la_thm_b_1',
    chapterRef: 'App. B',
    theoremTitle: {
      de: 'Invertierbarkeit über Ringen vs. Körpern',
      en: 'Invertibility over Rings vs. Fields',
      fr: 'Inversibilité sur un anneau vs. un corps',
      it: 'Invertibilità su anelli vs. campi'
    },
    theoremStatement: {
      de: 'Über einem Körper $K$ ist $A \\in \\mathrm{M}_n(K)$ invertierbar genau dann, wenn $\\det(A) \\ne 0$. Über einem Ring $R$ (z.B. $\\mathbb{Z}$) braucht man $\\det(A) \\in R^\\times$.',
      en: 'Over a field $K$, $A \\in \\mathrm{M}_n(K)$ is invertible iff $\\det(A) \\ne 0$. Over a ring $R$ (like $\\mathbb{Z}$), one needs $\\det(A) \\in R^\\times$.',
      fr: 'Sur un corps $K$, $A$ est inversible ssi $\\det(A) \\ne 0$. Sur un anneau $R$ (ex. $\\mathbb{Z}$), il faut $\\det(A) \\in R^\\times$.',
      it: 'Su un campo $K$, $A \\in \\mathrm{M}_n(K)$ è invertibile se e solo se $\\det(A) \\ne 0$. Su un anello $R$ (come $\\mathbb{Z}$), occorre $\\det(A) \\in R^\\times$.'
    },
    hypotheses: [
      {
        id: 'field',
        hypothesisLabel: { de: '$K$ ist Körper (statt Ring $\\mathbb{Z}$)', en: '$K$ is a field (not $\\mathbb{Z}$)', fr: '$K$ est un corps (pas $\\mathbb{Z}$)', it: '$K$ è un campo (non l\'anello $\\mathbb{Z}$)' },
        prompt: {
          de: 'Über dem Ring $\\mathbb{Z}$: Welche Matrix hat $\\det(A) \\ne 0$, ist aber NICHT in $GL_2(\\mathbb{Z})$?',
          en: 'Over the ring $\\mathbb{Z}$: which matrix has $\\det(A) \\ne 0$ yet is NOT in $GL_2(\\mathbb{Z})$?',
          fr: 'Sur l\'anneau $\\mathbb{Z}$ : quelle matrice a $\\det(A) \\ne 0$ sans appartenir à $GL_2(\\mathbb{Z})$ ?',
          it: 'Sull\'anello $\\mathbb{Z}$: quale matrice ha $\\det(A) \\ne 0$ ma NON appartiene a $GL_2(\\mathbb{Z})$?'
        },
        options: [
          {
            id: 'a',
            text: { de: '$A = \\begin{pmatrix} 2 & 0 \\\\ 0 & 1 \\end{pmatrix}$ ($\\det(A) = 2 \\notin \\{\\pm 1\\}$)', en: '$A = \\begin{pmatrix} 2 & 0 \\\\ 0 & 1 \\end{pmatrix}$ ($\\det(A) = 2 \\notin \\{\\pm 1\\}$)', fr: '$A = \\begin{pmatrix} 2 & 0 \\\\ 0 & 1 \\end{pmatrix}$ ($\\det(A) = 2 \\notin \\{\\pm 1\\}$)', it: '$A = \\begin{pmatrix} 2 & 0 \\\\ 0 & 1 \\end{pmatrix}$ ($\\det(A) = 2 \\notin \\{\\pm 1\\}$)' },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $A^{-1} = \\operatorname{diag}(1/2, 1)$ hat keinen Eintrag in $\\mathbb{Z}$, weil $2$ keine Einheit in $\\mathbb{Z}$ ist.',
              en: 'Correct! $A^{-1} = \\operatorname{diag}(1/2, 1)$ is not integer-valued because $2$ is not a unit in $\\mathbb{Z}$.',
              fr: 'Exact ! $A^{-1}$ n\'est pas à coefficients entiers car $2 \\notin \\mathbb{Z}^\\times$.',
              it: 'Esatto! $A^{-1} = \\operatorname{diag}(1/2, 1)$ non è a coefficienti interi perché $2$ non è un\'unità in $\\mathbb{Z}$.'
            }
          },
          {
            id: 'b',
            text: { de: '$A = \\begin{pmatrix} 1 & 2 \\\\ 0 & 1 \\end{pmatrix}$', en: '$A = \\begin{pmatrix} 1 & 2 \\\\ 0 & 1 \\end{pmatrix}$', fr: '$A = \\begin{pmatrix} 1 & 2 \\\\ 0 & 1 \\end{pmatrix}$', it: '$A = \\begin{pmatrix} 1 & 2 \\\\ 0 & 1 \\end{pmatrix}$' },
            isCorrect: false,
            explanation: {
              de: 'Hier ist $\\det(A) = 1 \\in \\mathbb{Z}^\\times$, also liegt $A^{-1} = \\begin{pmatrix} 1 & -2 \\\\ 0 & 1 \\end{pmatrix}$ sehr wohl in $GL_2(\\mathbb{Z})$!',
              en: 'Here $\\det(A) = 1 \\in \\mathbb{Z}^\\times$, so $A^{-1} \\in GL_2(\\mathbb{Z})$!',
              fr: 'Ici $\\det(A) = 1 \\in \\mathbb{Z}^\\times$, donc $A \\in GL_2(\\mathbb{Z})$ !',
              it: 'Qui $\\det(A) = 1 \\in \\mathbb{Z}^\\times$, quindi $A^{-1} = \\begin{pmatrix} 1 & -2 \\\\ 0 & 1 \\end{pmatrix}$ appartiene eccome a $GL_2(\\mathbb{Z})$!'
            }
          }
        ]
      }
    ]
  },

  // ======================== ANALYSIS 1 (EXPANSION) ========================
  {
    id: 'ce_ana_inj_comp',
    courseId: 'trivial_analysis1_v1',
    cardId: 'ana_def_1_5',
    chapterRef: 'Ch. 1',
    theoremTitle: {
      de: 'Komposition & Injektivität / Surjektivität',
      en: 'Composition & Injectivity / Surjectivity',
      fr: 'Composition & injectivité / surjectivité',
      it: 'Composizione & iniettività / suriettività'
    },
    theoremStatement: {
      de: 'Ist $g \\circ f : A \\to C$ injektiv, so ist $f$ injektiv (aber nicht zwingend $g$). Ist $g \\circ f$ surjektiv, so ist $g$ surjektiv (aber nicht zwingend $f$).',
      en: 'If $g \\circ f : A \\to C$ is injective, then $f$ is injective (but not necessarily $g$). If $g \\circ f$ is surjective, then $g$ is surjective (but not necessarily $f$).',
      fr: 'Si $g \\circ f : A \\to C$ est injective, alors $f$ est injective (mais pas nécessairement $g$). Si $g \\circ f$ est surjective, alors $g$ est surjective (mais pas nécessairement $f$).',
      it: 'Se $g \\circ f : A \\to C$ è iniettiva, allora $f$ è iniettiva (ma non necessariamente $g$). Se $g \\circ f$ è suriettiva, allora $g$ è suriettiva (ma non necessariamente $f$).'
    },
    hypotheses: [
      {
        id: 'outer_inj',
        hypothesisLabel: {
          de: 'Verwechslung: $g \\circ f$ injektiv $\\Rightarrow g$ injektiv?',
          en: 'Pitfall: $g \\circ f$ injective $\\Rightarrow g$ injective?',
          fr: 'Piège : $g \\circ f$ injective $\\Rightarrow g$ injective ?',
          it: 'Errore comune: $g \\circ f$ iniettiva $\\Rightarrow g$ iniettiva?'
        },
        prompt: {
          de: 'Welches Paar $(f, g)$ zeigt, dass $g \\circ f$ injektiv sein kann, obwohl $g$ NICHT injektiv ist?',
          en: 'Which pair $(f, g)$ shows that $g \\circ f$ can be injective even though $g$ is NOT injective?',
          fr: 'Quelle paire $(f, g)$ montre que $g \\circ f$ peut être injective alors que $g$ n\'est PAS injective ?',
          it: 'Quale coppia $(f, g)$ mostra che $g \\circ f$ può essere iniettiva anche se $g$ NON è iniettiva?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$f : \\{0\\} \\to \\{0, 1\\},\\; f(0) = 0$ und $g : \\{0, 1\\} \\to \\{0\\},\\; g(0)=g(1)=0$',
              en: '$f : \\{0\\} \\to \\{0, 1\\},\\; f(0) = 0$ and $g : \\{0, 1\\} \\to \\{0\\},\\; g(0)=g(1)=0$',
              fr: '$f : \\{0\\} \\to \\{0, 1\\},\\; f(0) = 0$ et $g : \\{0, 1\\} \\to \\{0\\},\\; g(0)=g(1)=0$',
              it: '$f : \\{0\\} \\to \\{0, 1\\},\\; f(0) = 0$ e $g : \\{0, 1\\} \\to \\{0\\},\\; g(0)=g(1)=0$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $g \\circ f : \\{0\\} \\to \\{0\\}$ ist die Identität (injektiv), aber $g(0) = g(1) = 0$ ist nicht injektiv.',
              en: 'Correct! $g \\circ f : \\{0\\} \\to \\{0\\}$ is the identity (injective), yet $g(0) = g(1) = 0$ is not injective.',
              fr: 'Exact ! $g \\circ f : \\{0\\} \\to \\{0\\}$ est l\'identité (injective), mais $g(0) = g(1) = 0$ n\'est pas injective.',
              it: 'Esatto! $g \\circ f : \\{0\\} \\to \\{0\\}$ è l\'identità (iniettiva), ma $g(0) = g(1) = 0$ non è iniettiva.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$f(x) = x^2$ auf $\\mathbb{R}$ und $g(y) = y$',
              en: '$f(x) = x^2$ on $\\mathbb{R}$ and $g(y) = y$',
              fr: '$f(x) = x^2$ sur $\\mathbb{R}$ et $g(y) = y$',
              it: '$f(x) = x^2$ su $\\mathbb{R}$ e $g(y) = y$'
            },
            isCorrect: false,
            explanation: {
              de: 'Hier ist $(g \\circ f)(x) = x^2$ selbst nicht injektiv.',
              en: 'Here $(g \\circ f)(x) = x^2$ is not injective itself.',
              fr: 'Ici $(g \\circ f)(x) = x^2$ n\'est pas injective elle-même.',
              it: 'Qui $(g \\circ f)(x) = x^2$ non è iniettiva essa stessa.'
            }
          }
        ]
      },
      {
        id: 'inner_surj',
        hypothesisLabel: {
          de: 'Verwechslung: $g \\circ f$ surjektiv $\\Rightarrow f$ surjektiv?',
          en: 'Pitfall: $g \\circ f$ surjective $\\Rightarrow f$ surjective?',
          fr: 'Piège : $g \\circ f$ surjective $\\Rightarrow f$ surjective ?',
          it: 'Errore comune: $g \\circ f$ suriettiva $\\Rightarrow f$ suriettiva?'
        },
        prompt: {
          de: 'Welches Paar $(f, g)$ hat surjektives $g \\circ f$, obwohl $f$ NICHT surjektiv ist?',
          en: 'Which pair $(f, g)$ has surjective $g \\circ f$, even though $f$ is NOT surjective?',
          fr: 'Quelle paire $(f, g)$ a $g \\circ f$ surjective alors que $f$ n\'est PAS surjective ?',
          it: 'Quale coppia $(f, g)$ ha $g \\circ f$ suriettiva anche se $f$ NON è suriettiva?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$f : [0; \\infty) \\to \\mathbb{R},\\; f(x) = x$ und $g : \\mathbb{R} \\to [0; \\infty),\\; g(y) = y^2$',
              en: '$f : [0; \\infty) \\to \\mathbb{R},\\; f(x) = x$ and $g : \\mathbb{R} \\to [0; \\infty),\\; g(y) = y^2$',
              fr: '$f : [0; \\infty) \\to \\mathbb{R},\\; f(x) = x$ et $g : \\mathbb{R} \\to [0; \\infty),\\; g(y) = y^2$',
              it: '$f : [0; \\infty) \\to \\mathbb{R},\\; f(x) = x$ e $g : \\mathbb{R} \\to [0; \\infty),\\; g(y) = y^2$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $(g \\circ f)(x) = x^2$ ist surjektiv von $[0; \\infty)$ auf $[0; \\infty)$, aber $f : [0; \\infty) \\to \\mathbb{R}$ trifft keine negativen Zahlen.',
              en: 'Correct! $(g \\circ f)(x) = x^2$ is surjective from $[0; \\infty)$ onto $[0; \\infty)$, yet $f : [0; \\infty) \\to \\mathbb{R}$ misses all negative numbers.',
              fr: 'Exact ! $(g \\circ f)(x) = x^2$ est surjective de $[0; \\infty)$ sur $[0; \\infty)$, mais $f : [0; \\infty) \\to \\mathbb{R}$ n\'atteint aucun nombre négatif.',
              it: 'Esatto! $(g \\circ f)(x) = x^2$ è suriettiva da $[0; \\infty)$ su $[0; \\infty)$, ma $f : [0; \\infty) \\to \\mathbb{R}$ non raggiunge alcun numero negativo.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$f(x) = 2x$ und $g(y) = y + 1$ auf $\\mathbb{R}$',
              en: '$f(x) = 2x$ and $g(y) = y + 1$ on $\\mathbb{R}$',
              fr: '$f(x) = 2x$ et $g(y) = y + 1$ sur $\\mathbb{R}$',
              it: '$f(x) = 2x$ e $g(y) = y + 1$ su $\\mathbb{R}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Hier sind sowohl $f$ als auch $g$ bijektiv, also kein Gegenbeispiel.',
              en: 'Here both $f$ and $g$ are bijective, so this is not a counterexample.',
              fr: 'Ici $f$ et $g$ sont toutes deux bijectives, donc ce n\'est pas un contre-exemple.',
              it: 'Qui sia $f$ che $g$ sono biiettive, quindi non è un controesempio.'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_ana_supremum',
    courseId: 'trivial_analysis1_v1',
    cardId: 'ana_thm_2_11',
    chapterRef: 'Ch. 2',
    theoremTitle: {
      de: 'Supremumprinzip in $\\mathbb{R}$',
      en: 'Supremum Principle in $\\mathbb{R}$',
      fr: 'Propriété de la borne supérieure dans $\\mathbb{R}$',
      it: 'Principio dell\'estremo superiore in $\\mathbb{R}$'
    },
    theoremStatement: {
      de: 'Jede nichtleere, nach oben beschränkte Teilmenge $A \\subseteq \\mathbb{R}$ besitzt ein Supremum $\\sup A \\in \\mathbb{R}$.',
      en: 'Every non-empty subset $A \\subseteq \\mathbb{R}$ bounded from above has a supremum $\\sup A \\in \\mathbb{R}$.',
      fr: 'Toute partie non vide et majorée $A \\subseteq \\mathbb{R}$ admet une borne supérieure $\\sup A \\in \\mathbb{R}$.',
      it: 'Ogni sottoinsieme non vuoto $A \\subseteq \\mathbb{R}$ limitato superiormente ammette un estremo superiore $\\sup A \\in \\mathbb{R}$.'
    },
    hypotheses: [
      {
        id: 'complete_R',
        hypothesisLabel: {
          de: 'Grundkörper $\\mathbb{R}$ (statt $\\mathbb{Q}$)',
          en: 'Base field $\\mathbb{R}$ (instead of $\\mathbb{Q}$)',
          fr: 'Corps de base $\\mathbb{R}$ (au lieu de $\\mathbb{Q}$)',
          it: 'Campo di base $\\mathbb{R}$ (invece di $\\mathbb{Q}$)'
        },
        prompt: {
          de: 'Ersetzt man $\\mathbb{R}$ durch $\\mathbb{Q}$: Welche nichtleere, nach oben beschränkte Menge hat KEIN Supremum in $\\mathbb{Q}$?',
          en: 'Replacing $\\mathbb{R}$ with $\\mathbb{Q}$: which non-empty set bounded from above has NO supremum in $\\mathbb{Q}$?',
          fr: 'En remplaçant $\\mathbb{R}$ par $\\mathbb{Q}$ : quelle partie non vide et majorée n\'a PAS de borne supérieure dans $\\mathbb{Q}$ ?',
          it: 'Sostituendo $\\mathbb{R}$ con $\\mathbb{Q}$: quale insieme non vuoto e limitato superiormente NON ammette estremo superiore in $\\mathbb{Q}$?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$A = \\{q \\in \\mathbb{Q} : q^2 < 2\\}$',
              en: '$A = \\{q \\in \\mathbb{Q} : q^2 < 2\\}$',
              fr: '$A = \\{q \\in \\mathbb{Q} : q^2 < 2\\}$',
              it: '$A = \\{q \\in \\mathbb{Q} : q^2 < 2\\}$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Das Supremum in $\\mathbb{R}$ ist $\\sqrt{2} \\notin \\mathbb{Q}$, daher existiert in $\\mathbb{Q}$ keine kleinste obere Schranke.',
              en: 'Correct! The supremum in $\\mathbb{R}$ is $\\sqrt{2} \\notin \\mathbb{Q}$, so no least upper bound exists in $\\mathbb{Q}$.',
              fr: 'Exact ! La borne supérieure dans $\\mathbb{R}$ est $\\sqrt{2} \\notin \\mathbb{Q}$, il n\'existe donc pas de plus petit majorant dans $\\mathbb{Q}$.',
              it: 'Esatto! L\'estremo superiore in $\\mathbb{R}$ è $\\sqrt{2} \\notin \\mathbb{Q}$, quindi in $\\mathbb{Q}$ non esiste un minimo maggiorante.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$A = \\{q \\in \\mathbb{Q} : q < 2\\}$',
              en: '$A = \\{q \\in \\mathbb{Q} : q < 2\\}$',
              fr: '$A = \\{q \\in \\mathbb{Q} : q < 2\\}$',
              it: '$A = \\{q \\in \\mathbb{Q} : q < 2\\}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Hier liegt das Supremum $\\sup A = 2$ sehr wohl in $\\mathbb{Q}$!',
              en: 'Here the supremum $\\sup A = 2$ does lie in $\\mathbb{Q}$!',
              fr: 'Ici la borne supérieure $\\sup A = 2$ appartient bien à $\\mathbb{Q}$ !',
              it: 'Qui l\'estremo superiore $\\sup A = 2$ appartiene eccome a $\\mathbb{Q}$!'
            }
          }
        ]
      },
      {
        id: 'bounded_above',
        hypothesisLabel: {
          de: 'Nach oben beschränkt',
          en: 'Bounded from above',
          fr: 'Majorée',
          it: 'Limitato superiormente'
        },
        prompt: {
          de: 'Ohne Beschränktheit nach oben: Welche Teilmenge von $\\mathbb{R}$ hat kein reelles Supremum?',
          en: 'Without being bounded from above: which subset of $\\mathbb{R}$ has no real supremum?',
          fr: 'Sans être majorée : quelle partie de $\\mathbb{R}$ n\'a pas de borne supérieure réelle ?',
          it: 'Senza limitatezza superiore: quale sottoinsieme di $\\mathbb{R}$ non ammette estremo superiore reale?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$A = \\mathbb{N} = \\{0, 1, 2, \\dots\\}$',
              en: '$A = \\mathbb{N} = \\{0, 1, 2, \\dots\\}$',
              fr: '$A = \\mathbb{N} = \\{0, 1, 2, \\dots\\}$',
              it: '$A = \\mathbb{N} = \\{0, 1, 2, \\dots\\}$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Nach dem Archimedes-Prinzip ist $\\mathbb{N}$ unbeschränkt nach oben und besitzt kein Supremum in $\\mathbb{R}$.',
              en: 'Correct! By the Archimedean property, $\\mathbb{N}$ is unbounded from above and has no supremum in $\\mathbb{R}$.',
              fr: 'Exact ! Par la propriété d\'Archimède, $\\mathbb{N}$ n\'est pas majoré et n\'a pas de borne supérieure dans $\\mathbb{R}$.',
              it: 'Esatto! Per la proprietà archimedea, $\\mathbb{N}$ non è limitato superiormente e non ha estremo superiore in $\\mathbb{R}$.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$A = \\{1 - 1/n : n \\ge 1\\}$',
              en: '$A = \\{1 - 1/n : n \\ge 1\\}$',
              fr: '$A = \\{1 - 1/n : n \\ge 1\\}$',
              it: '$A = \\{1 - 1/n : n \\ge 1\\}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Diese Menge ist durch $1$ nach oben beschränkt mit $\\sup A = 1 \\in \\mathbb{R}$.',
              en: 'This set is bounded above by $1$ with $\\sup A = 1 \\in \\mathbb{R}$.',
              fr: 'Cet ensemble est majoré par $1$ avec $\\sup A = 1 \\in \\mathbb{R}$.',
              it: 'Questo insieme è limitato superiormente da $1$ con $\\sup A = 1 \\in \\mathbb{R}$.'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_ana_bw',
    courseId: 'trivial_analysis1_v1',
    cardId: 'ana_thm_bw',
    chapterRef: 'Ch. 3',
    theoremTitle: {
      de: 'Satz von Bolzano-Weierstrass',
      en: 'Bolzano-Weierstrass Theorem',
      fr: 'Théorème de Bolzano-Weierstrass',
      it: 'Teorema di Bolzano-Weierstrass'
    },
    theoremStatement: {
      de: 'Jede beschränkte reelle Folge $(a_n)_{n \\in \\mathbb{N}}$ besitzt mindestens eine konvergente Teilfolge.',
      en: 'Every bounded real sequence $(a_n)_{n \\in \\mathbb{N}}$ has at least one convergent subsequence.',
      fr: 'Toute suite réelle bornée $(a_n)_{n \\in \\mathbb{N}}$ admet au moins une sous-suite convergente.',
      it: 'Ogni successione reale limitata $(a_n)_{n \\in \\mathbb{N}}$ ammette almeno una sottosuccessione convergente.'
    },
    hypotheses: [
      {
        id: 'bounded',
        hypothesisLabel: {
          de: '$(a_n)$ beschränkt',
          en: '$(a_n)$ bounded',
          fr: '$(a_n)$ bornée',
          it: '$(a_n)$ limitata'
        },
        prompt: {
          de: 'Ohne Beschränktheit: Welche Folge hat KEINE einzige konvergente Teilfolge?',
          en: 'Without boundedness: which sequence has NO convergent subsequence at all?',
          fr: 'Sans caractère borné : quelle suite n\'admet AUCUNE sous-suite convergente ?',
          it: 'Senza limitatezza: quale successione NON ammette alcuna sottosuccessione convergente?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$a_n = n$',
              en: '$a_n = n$',
              fr: '$a_n = n$',
              it: '$a_n = n$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Jede Teilfolge $(n_k)$ erfüllt $n_k \\ge k \\to \\infty$, divergiert also bestimmt gegen $+\\infty$.',
              en: 'Correct! Every subsequence $(n_k)$ satisfies $n_k \\ge k \\to \\infty$, so it diverges to $+\\infty$.',
              fr: 'Exact ! Toute sous-suite $(n_k)$ vérifie $n_k \\ge k \\to \\infty$, donc diverge vers $+\\infty$.',
              it: 'Esatto! Ogni sottosuccessione $(n_k)$ verifica $n_k \\ge k \\to \\infty$, quindi diverge a $+\\infty$.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$a_n = (-1)^n \\cdot n$',
              en: '$a_n = (-1)^n \\cdot n$',
              fr: '$a_n = (-1)^n \\cdot n$',
              it: '$a_n = (-1)^n \\cdot n$'
            },
            isCorrect: false,
            explanation: {
              de: 'Stimmt zwar auch (divergiert nach $\\pm\\infty$), aber $a_n = n$ ist das kanonische Minimalbeispiel — prüfe auch die Teilfolgen-Falle unten!',
              en: 'Also diverges to $\\pm\\infty$, but $a_n = n$ is the canonical minimal example — also check the subsequence trap below!',
              fr: 'Diverge aussi vers $\\pm\\infty$, mais $a_n = n$ est l\'exemple minimal canonique — vérifiez aussi le piège de sous-suite ci-dessous !',
              it: 'Diverge anch\'essa a $\\pm\\infty$, ma $a_n = n$ è l\'esempio minimale canonico — controlla anche la trappola della sottosuccessione qui sotto!'
            }
          },
          {
            id: 'c',
            text: {
              de: '$a_{2k} = 0,\\; a_{2k+1} = k$',
              en: '$a_{2k} = 0,\\; a_{2k+1} = k$',
              fr: '$a_{2k} = 0,\\; a_{2k+1} = k$',
              it: '$a_{2k} = 0,\\; a_{2k+1} = k$'
            },
            isCorrect: false,
            explanation: {
              de: 'Unbeschränkt, aber die gerade Teilfolge $a_{2k} = 0$ konvergiert trotzdem gegen $0$!',
              en: 'Unbounded, yet the even subsequence $a_{2k} = 0$ still converges to $0$!',
              fr: 'Non bornée, mais la sous-suite paire $a_{2k} = 0$ converge tout de même vers $0$ !',
              it: 'È illimitata, ma la sottosuccessione di indice pari $a_{2k} = 0$ converge comunque a $0$!'
            }
          }
        ]
      },
      {
        id: 'whole_seq',
        hypothesisLabel: {
          de: 'Teilfolge (nicht ganze Folge!)',
          en: 'Subsequence (not the whole sequence!)',
          fr: 'Sous-suite (pas toute la suite !)',
          it: 'Sottosuccessione (non l\'intera successione!)'
        },
        prompt: {
          de: 'Welche beschränkte Folge zeigt, dass die GANZE Folge nicht konvergieren muss?',
          en: 'Which bounded sequence shows that the ENTIRE sequence need not converge?',
          fr: 'Quelle suite bornée montre que la suite ENTIÈRE ne converge pas nécessairement ?',
          it: 'Quale successione limitata mostra che l\'INTERA successione non deve necessariamente convergere?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$a_n = (-1)^n$',
              en: '$a_n = (-1)^n$',
              fr: '$a_n = (-1)^n$',
              it: '$a_n = (-1)^n$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $|a_n| = 1$ ist beschränkt mit zwei Häufungspunkten $\\pm 1$, daher divergiert $(a_n)$.',
              en: 'Correct! $|a_n| = 1$ is bounded with two accumulation points $\\pm 1$, so $(a_n)$ diverges.',
              fr: 'Exact ! $|a_n| = 1$ est bornée avec deux valeurs d\'adhérence $\\pm 1$, donc $(a_n)$ diverge.',
              it: 'Esatto! $|a_n| = 1$ è limitata con due punti di accumulazione $\\pm 1$, quindi $(a_n)$ diverge.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$a_n = (-1)^n / n$',
              en: '$a_n = (-1)^n / n$',
              fr: '$a_n = (-1)^n / n$',
              it: '$a_n = (-1)^n / n$'
            },
            isCorrect: false,
            explanation: {
              de: 'Diese Folge konvergiert gegen $0$.',
              en: 'This sequence converges to $0$.',
              fr: 'Cette suite converge vers $0$.',
              it: 'Questa successione converge a $0$.'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_ana_monotone',
    courseId: 'trivial_analysis1_v1',
    cardId: 'ana_thm_monotone',
    chapterRef: 'Ch. 3',
    theoremTitle: {
      de: 'Monotone Konvergenz',
      en: 'Monotone Convergence',
      fr: 'Convergence monotone',
      it: 'Convergenza monotona'
    },
    theoremStatement: {
      de: 'Jede monoton wachsende und nach oben beschränkte Folge $(a_n)$ in $\\mathbb{R}$ konvergiert gegen $\\sup_n a_n$.',
      en: 'Every monotonically increasing sequence $(a_n)$ in $\\mathbb{R}$ that is bounded from above converges to $\\sup_n a_n$.',
      fr: 'Toute suite croissante et majorée $(a_n)$ dans $\\mathbb{R}$ converge vers $\\sup_n a_n$.',
      it: 'Ogni successione monotona crescente e limitata superiormente $(a_n)$ in $\\mathbb{R}$ converge a $\\sup_n a_n$.'
    },
    hypotheses: [
      {
        id: 'monotone',
        hypothesisLabel: {
          de: 'Monotonie',
          en: 'Monotonicity',
          fr: 'Monotonie',
          it: 'Monotonia'
        },
        prompt: {
          de: 'Ohne Monotonie: Welche beschränkte Folge konvergiert NICHT?',
          en: 'Without monotonicity: which bounded sequence does NOT converge?',
          fr: 'Sans monotonie : quelle suite bornée ne converge PAS ?',
          it: 'Senza monotonia: quale successione limitata NON converge?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$a_n = \\sin(n \\pi / 2)$',
              en: '$a_n = \\sin(n \\pi / 2)$',
              fr: '$a_n = \\sin(n \\pi / 2)$',
              it: '$a_n = \\sin(n \\pi / 2)$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Sie liegt in $[-1; 1]$, oszilliert aber zyklisch durch $0, 1, 0, -1, \\dots$ ohne Grenzwert.',
              en: 'Correct! It lies in $[-1; 1]$, yet cycles through $0, 1, 0, -1, \\dots$ with no limit.',
              fr: 'Exact ! Elle reste dans $[-1; 1]$, mais oscille cycliquement entre $0, 1, 0, -1, \\dots$ sans limite.',
              it: 'Esatto! Resta in $[-1; 1]$, ma oscilla ciclicamente tra $0, 1, 0, -1, \\dots$ senza limite.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$a_n = 1 - 2^{-n}$',
              en: '$a_n = 1 - 2^{-n}$',
              fr: '$a_n = 1 - 2^{-n}$',
              it: '$a_n = 1 - 2^{-n}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Diese Folge ist monoton wachsend und konvergiert gegen $1$.',
              en: 'This sequence is monotonically increasing and converges to $1$.',
              fr: 'Cette suite est croissante et converge vers $1$.',
              it: 'Questa successione è monotona crescente e converge a $1$.'
            }
          }
        ]
      },
      {
        id: 'bounded',
        hypothesisLabel: {
          de: 'Nach oben beschränkt',
          en: 'Bounded from above',
          fr: 'Majorée',
          it: 'Limitata superiormente'
        },
        prompt: {
          de: 'Welche monoton wachsende Folge mit $a_{n+1} - a_n \\to 0$ ist dennoch unbeschränkt und divergiert?',
          en: 'Which monotonically increasing sequence with $a_{n+1} - a_n \\to 0$ is still unbounded and diverges?',
          fr: 'Quelle suite croissante vérifiant $a_{n+1} - a_n \\to 0$ est néanmoins non majorée et diverge ?',
          it: 'Quale successione monotona crescente con $a_{n+1} - a_n \\to 0$ è comunque illimitata e diverge?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$H_n = \\sum_{k=1}^n \\frac{1}{k}$ (harmonische Partialsumme)',
              en: '$H_n = \\sum_{k=1}^n \\frac{1}{k}$ (harmonic partial sum)',
              fr: '$H_n = \\sum_{k=1}^n \\frac{1}{k}$ (somme partielle harmonique)',
              it: '$H_n = \\sum_{k=1}^n \\frac{1}{k}$ (somma parziale armonica)'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Obwohl $H_{n+1} - H_n = \\frac{1}{n+1} \\to 0$, wächst $H_n$ wie $\\log n \\to \\infty$.',
              en: 'Correct! Even though $H_{n+1} - H_n = \\frac{1}{n+1} \\to 0$, $H_n$ grows like $\\log n \\to \\infty$.',
              fr: 'Exact ! Bien que $H_{n+1} - H_n = \\frac{1}{n+1} \\to 0$, $H_n$ croît comme $\\log n \\to \\infty$.',
              it: 'Esatto! Nonostante $H_{n+1} - H_n = \\frac{1}{n+1} \\to 0$, $H_n$ cresce come $\\log n \\to \\infty$.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$s_n = \\sum_{k=1}^n \\frac{1}{k^2}$',
              en: '$s_n = \\sum_{k=1}^n \\frac{1}{k^2}$',
              fr: '$s_n = \\sum_{k=1}^n \\frac{1}{k^2}$',
              it: '$s_n = \\sum_{k=1}^n \\frac{1}{k^2}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Diese Folge ist durch $2$ nach oben beschränkt und konvergiert gegen $\\pi^2/6$.',
              en: 'This sequence is bounded above by $2$ and converges to $\\pi^2/6$.',
              fr: 'Cette suite est majorée par $2$ et converge vers $\\pi^2/6$.',
              it: 'Questa successione è limitata superiormente da $2$ e converge a $\\pi^2/6$.'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_ana_leibniz',
    courseId: 'trivial_analysis1_v1',
    cardId: 'ana_thm_4_15',
    chapterRef: 'Ch. 4',
    theoremTitle: {
      de: 'Leibniz-Kriterium für alternierende Reihen',
      en: 'Leibniz Criterion for Alternating Series',
      fr: 'Critère de Leibniz pour les séries alternées',
      it: 'Criterio di Leibniz per le serie a segni alterni'
    },
    theoremStatement: {
      de: 'Ist $(a_n)$ eine monoton fallende Nullfolge mit $a_n \\ge 0$, so konvergiert $\\sum_{n=1}^\\infty (-1)^n a_n$.',
      en: 'If $(a_n)$ is a monotonically decreasing null sequence with $a_n \\ge 0$, then $\\sum_{n=1}^\\infty (-1)^n a_n$ converges.',
      fr: 'Si $(a_n)$ est une suite décroissante de limite nulle avec $a_n \\ge 0$, alors $\\sum_{n=1}^\\infty (-1)^n a_n$ converge.',
      it: 'Se $(a_n)$ è una successione monotona decrescente infinitesima con $a_n \\ge 0$, allora $\\sum_{n=1}^\\infty (-1)^n a_n$ converge.'
    },
    hypotheses: [
      {
        id: 'monotone_dec',
        hypothesisLabel: {
          de: '$(a_n)$ monoton fallend',
          en: '$(a_n)$ monotonically decreasing',
          fr: '$(a_n)$ décroissante',
          it: '$(a_n)$ monotona decrescente'
        },
        prompt: {
          de: 'Ohne Monotonie: Welche alternierende Reihe hat $a_n \\to 0$, divergiert aber trotzdem?',
          en: 'Without monotonicity: which alternating series has $a_n \\to 0$, yet still diverges?',
          fr: 'Sans monotonie : quelle série alternée vérifie $a_n \\to 0$ tout en divergeant ?',
          it: 'Senza monotonia: quale serie a segni alterni verifica $a_n \\to 0$, ma diverge comunque?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$a_{2k} = \\frac{1}{k}$, $a_{2k-1} = \\frac{1}{k^2}$ in $\\sum (-1)^n a_n$',
              en: '$a_{2k} = \\frac{1}{k}$, $a_{2k-1} = \\frac{1}{k^2}$ in $\\sum (-1)^n a_n$',
              fr: '$a_{2k} = \\frac{1}{k}$, $a_{2k-1} = \\frac{1}{k^2}$ dans $\\sum (-1)^n a_n$',
              it: '$a_{2k} = \\frac{1}{k}$, $a_{2k-1} = \\frac{1}{k^2}$ in $\\sum (-1)^n a_n$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Die geraden Glieder summieren sich wie $+\\sum 1/k = +\\infty$, während $-\\sum 1/k^2$ endlich bleibt!',
              en: 'Correct! The even terms sum like $+\\sum 1/k = +\\infty$, while $-\\sum 1/k^2$ stays finite!',
              fr: 'Exact ! Les termes pairs somment comme $+\\sum 1/k = +\\infty$, tandis que $-\\sum 1/k^2$ reste fini !',
              it: 'Esatto! I termini di indice pari si sommano come $+\\sum 1/k = +\\infty$, mentre $-\\sum 1/k^2$ resta finito!'
            }
          },
          {
            id: 'b',
            text: {
              de: '$\\sum_{n=1}^\\infty \\frac{(-1)^n}{\\sqrt{n}}$',
              en: '$\\sum_{n=1}^\\infty \\frac{(-1)^n}{\\sqrt{n}}$',
              fr: '$\\sum_{n=1}^\\infty \\frac{(-1)^n}{\\sqrt{n}}$',
              it: '$\\sum_{n=1}^\\infty \\frac{(-1)^n}{\\sqrt{n}}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Hier ist $1/\\sqrt{n}$ monoton fallend gegen $0$, die Reihe konvergiert nach Leibniz.',
              en: 'Here $1/\\sqrt{n}$ decreases monotonically to $0$, so the series converges by Leibniz.',
              fr: 'Ici $1/\\sqrt{n}$ décroît vers $0$, donc la série converge par le critère de Leibniz.',
              it: 'Qui $1/\\sqrt{n}$ decresce monotonicamente a $0$, quindi la serie converge per il criterio di Leibniz.'
            }
          }
        ]
      },
      {
        id: 'null_seq',
        hypothesisLabel: {
          de: '$a_n \\to 0$',
          en: '$a_n \\to 0$',
          fr: '$a_n \\to 0$',
          it: '$a_n \\to 0$'
        },
        prompt: {
          de: 'Ohne $a_n \\to 0$: Welche monoton fallende Folge liefert eine divergente alternierende Reihe?',
          en: 'Without $a_n \\to 0$: which monotonically decreasing sequence gives a divergent alternating series?',
          fr: 'Sans $a_n \\to 0$ : quelle suite décroissante donne une série alternée divergente ?',
          it: 'Senza $a_n \\to 0$: quale successione monotona decrescente produce una serie a segni alterni divergente?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$a_n = 1 + \\frac{1}{n}$',
              en: '$a_n = 1 + \\frac{1}{n}$',
              fr: '$a_n = 1 + \\frac{1}{n}$',
              it: '$a_n = 1 + \\frac{1}{n}$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $a_n \\searrow 1 \\ne 0$ verletzt das notwendige Konvergenzkriterium.',
              en: 'Correct! $a_n \\searrow 1 \\ne 0$ violates the necessary condition for series convergence.',
              fr: 'Exact ! $a_n \\searrow 1 \\ne 0$ viole la condition nécessaire de convergence.',
              it: 'Esatto! $a_n \\searrow 1 \\ne 0$ viola la condizione necessaria di convergenza della serie.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$a_n = \\frac{1}{n}$',
              en: '$a_n = \\frac{1}{n}$',
              fr: '$a_n = \\frac{1}{n}$',
              it: '$a_n = \\frac{1}{n}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Hier ist $a_n \\to 0$ erfüllt und $\\sum (-1)^n / n = -\\log 2$ konvergiert.',
              en: 'Here $a_n \\to 0$ holds and $\\sum (-1)^n / n = -\\log 2$ converges.',
              fr: 'Ici $a_n \\to 0$ est vérifiée et $\\sum (-1)^n / n = -\\log 2$ converge.',
              it: 'Qui $a_n \\to 0$ è soddisfatta e $\\sum (-1)^n / n = -\\log 2$ converge.'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_ana_abs_conv',
    courseId: 'trivial_analysis1_v1',
    cardId: 'ana_thm_4_17',
    chapterRef: 'Ch. 4',
    theoremTitle: {
      de: 'Umordnungssatz & Cauchy-Produkt',
      en: 'Rearrangement Theorem & Cauchy Product',
      fr: 'Théorème de réarrangement & produit de Cauchy',
      it: 'Teorema di riordinamento & prodotto di Cauchy'
    },
    theoremStatement: {
      de: 'Absolut konvergente Reihen dürfen beliebig umgeordnet werden (mit unverändertem Grenzwert), und ihr Cauchy-Produkt konvergiert gegen das Produkt der Grenzwerte.',
      en: 'Absolutely convergent series may be rearranged arbitrarily (with unchanged sum), and their Cauchy product converges to the product of the limits.',
      fr: 'Les séries absolument convergentes peuvent être réarrangées arbitrairement (sans changer leur somme), et leur produit de Cauchy converge vers le produit des sommes.',
      it: 'Le serie assolutamente convergenti possono essere riordinate arbitrariamente (mantenendo invariata la somma), e il loro prodotto di Cauchy converge al prodotto delle somme.'
    },
    hypotheses: [
      {
        id: 'abs_cauchy',
        hypothesisLabel: {
          de: 'Absolute Konvergenz (beim Cauchy-Produkt)',
          en: 'Absolute convergence (for Cauchy product)',
          fr: 'Convergence absolue (pour le produit de Cauchy)',
          it: 'Convergenza assoluta (per il prodotto di Cauchy)'
        },
        prompt: {
          de: 'Welche bedingt konvergente Reihe hat ein DIVERGENTES Cauchy-Produkt mit sich selbst?',
          en: 'Which conditionally convergent series has a DIVERGENT Cauchy product with itself?',
          fr: 'Quelle série semi-convergente a un produit de Cauchy DIVERGENT avec elle-même ?',
          it: 'Quale serie condizionatamente convergente ha un prodotto di Cauchy DIVERGENTE con sé stessa?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$a_n = \\frac{(-1)^n}{\\sqrt{n+1}}$',
              en: '$a_n = \\frac{(-1)^n}{\\sqrt{n+1}}$',
              fr: '$a_n = \\frac{(-1)^n}{\\sqrt{n+1}}$',
              it: '$a_n = \\frac{(-1)^n}{\\sqrt{n+1}}$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Die Koeffizienten $c_n = \\sum_{k=0}^n a_k a_{n-k}$ erfüllen $|c_n| \\ge \\frac{n+1}{(n/2)+1} \\not\\to 0$, also divergiert $\\sum c_n$.',
              en: 'Correct! The coefficients $c_n = \\sum_{k=0}^n a_k a_{n-k}$ satisfy $|c_n| \\ge \\frac{n+1}{(n/2)+1} \\not\\to 0$, so $\\sum c_n$ diverges.',
              fr: 'Exact ! Les coefficients $c_n = \\sum_{k=0}^n a_k a_{n-k}$ vérifient $|c_n| \\ge \\frac{n+1}{(n/2)+1} \\not\\to 0$, donc $\\sum c_n$ diverge.',
              it: 'Esatto! I coefficienti $c_n = \\sum_{k=0}^n a_k a_{n-k}$ soddisfano $|c_n| \\ge \\frac{n+1}{(n/2)+1} \\not\\to 0$, quindi $\\sum c_n$ diverge.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$a_n = \\frac{(-1)^n}{2^n}$',
              en: '$a_n = \\frac{(-1)^n}{2^n}$',
              fr: '$a_n = \\frac{(-1)^n}{2^n}$',
              it: '$a_n = \\frac{(-1)^n}{2^n}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Diese geometrische Reihe konvergiert absolut, ihr Cauchy-Produkt konvergiert problemlos.',
              en: 'This geometric series converges absolutely, so its Cauchy product converges without issue.',
              fr: 'Cette série géométrique converge absolument, son produit de Cauchy converge sans problème.',
              it: 'Questa serie geometrica converge assolutamente, quindi il suo prodotto di Cauchy converge senza problemi.'
            }
          }
        ]
      },
      {
        id: 'abs_rearr',
        hypothesisLabel: {
          de: 'Absolute Konvergenz (bei Umordnung)',
          en: 'Absolute convergence (for rearrangement)',
          fr: 'Convergence absolue (pour le réarrangement)',
          it: 'Convergenza assoluta (per il riordinamento)'
        },
        prompt: {
          de: 'Welche konvergente Reihe ändert bei Umordnung ihren Grenzwert (Riemannscher Umordnungssatz)?',
          en: 'Which convergent series changes its sum under rearrangement (Riemann rearrangement theorem)?',
          fr: 'Quelle série convergente change de somme par réarrangement (théorème de réarrangement de Riemann) ?',
          it: 'Quale serie convergente cambia somma se riordinata (teorema di riordinamento di Riemann)?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$\\sum_{n=1}^\\infty \\frac{(-1)^{n-1}}{n}$ (alternierende harmonische Reihe)',
              en: '$\\sum_{n=1}^\\infty \\frac{(-1)^{n-1}}{n}$ (alternating harmonic series)',
              fr: '$\\sum_{n=1}^\\infty \\frac{(-1)^{n-1}}{n}$ (série harmonique alternée)',
              it: '$\\sum_{n=1}^\\infty \\frac{(-1)^{n-1}}{n}$ (serie armonica a segni alterni)'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Sie konvergiert bedingt gegen $\\log 2$, kann aber durch Umordnung auf jede reelle Zahl (oder $\\pm\\infty$) gebracht werden.',
              en: 'Correct! It converges conditionally to $\\log 2$, but can be rearranged to converge to any real number (or $\\pm\\infty$).',
              fr: 'Exact ! Elle est semi-convergente de somme $\\log 2$, mais peut être réarrangée pour converger vers n\'importe quel réel (ou $\\pm\\infty$).',
              it: 'Esatto! Converge condizionatamente a $\\log 2$, ma può essere riordinata per convergere a qualsiasi numero reale (o a $\\pm\\infty$).'
            }
          },
          {
            id: 'b',
            text: {
              de: '$\\sum_{n=1}^\\infty \\frac{(-1)^{n-1}}{n^2}$',
              en: '$\\sum_{n=1}^\\infty \\frac{(-1)^{n-1}}{n^2}$',
              fr: '$\\sum_{n=1}^\\infty \\frac{(-1)^{n-1}}{n^2}$',
              it: '$\\sum_{n=1}^\\infty \\frac{(-1)^{n-1}}{n^2}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Diese Reihe konvergiert absolut (da $\\sum 1/n^2 < \\infty$), jede Umordnung hat denselben Grenzwert.',
              en: 'This series converges absolutely (since $\\sum 1/n^2 < \\infty$), so every rearrangement has the same sum.',
              fr: 'Cette série converge absolument (car $\\sum 1/n^2 < \\infty$), tout réarrangement a la même somme.',
              it: 'Questa serie converge assolutamente (poiché $\\sum 1/n^2 < \\infty$), quindi ogni riordinamento ha la stessa somma.'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_ana_lhopital',
    courseId: 'trivial_analysis1_v1',
    cardId: 'ana_thm_7_14',
    chapterRef: 'Ch. 7',
    theoremTitle: {
      de: 'Regel von Bernoulli–de L’Hôpital',
      en: 'Bernoulli–L’Hôpital’s Rule',
      fr: 'Règle de Bernoulli–de L’Hôpital',
      it: 'Regola di Bernoulli–de L’Hôpital'
    },
    theoremStatement: {
      de: 'Liegt ein unbestimmter Ausdruck $0/0$ oder $\\infty/\\infty$ vor und existiert $\\lim_{x \\to a} \\frac{f\'(x)}{g\'(x)} = L$, so gilt auch $\\lim_{x \\to a} \\frac{f(x)}{g(x)} = L$.',
      en: 'If an indeterminate form $0/0$ or $\\infty/\\infty$ occurs and $\\lim_{x \\to a} \\frac{f\'(x)}{g\'(x)} = L$ exists, then $\\lim_{x \\to a} \\frac{f(x)}{g(x)} = L$ as well.',
      fr: 'En présence d\'une forme indéterminée $0/0$ ou $\\infty/\\infty$, si $\\lim_{x \\to a} \\frac{f\'(x)}{g\'(x)} = L$ existe, alors $\\lim_{x \\to a} \\frac{f(x)}{g(x)} = L$.',
      it: 'In presenza di una forma indeterminata $0/0$ oppure $\\infty/\\infty$, se esiste $\\lim_{x \\to a} \\frac{f\'(x)}{g\'(x)} = L$, allora vale anche $\\lim_{x \\to a} \\frac{f(x)}{g(x)} = L$.'
    },
    hypotheses: [
      {
        id: 'indeterminate',
        hypothesisLabel: {
          de: 'Unbestimmter Ausdruck ($0/0$ oder $\\infty/\\infty$)',
          en: 'Indeterminate form ($0/0$ or $\\infty/\\infty$)',
          fr: 'Forme indéterminée ($0/0$ ou $\\infty/\\infty$)',
          it: 'Forma indeterminata ($0/0$ oppure $\\infty/\\infty$)'
        },
        prompt: {
          de: 'Wo liefert blindes Differenzieren von Zähler und Nenner ein FALSCHES Resultat?',
          en: 'Where does blindly differentiating numerator and denominator give a WRONG result?',
          fr: 'Où la dérivation aveugle du numérateur et du dénominateur donne-t-elle un résultat FAUX ?',
          it: 'Dove la derivazione cieca di numeratore e denominatore produce un risultato SBAGLIATO?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$\\lim_{x \\to 0} \\frac{x + 1}{x + 2}$ (ergibt $\\frac{1}{2}$, aber $f\'/g\' = 1$)',
              en: '$\\lim_{x \\to 0} \\frac{x + 1}{x + 2}$ (equals $\\frac{1}{2}$, yet $f\'/g\' = 1$)',
              fr: '$\\lim_{x \\to 0} \\frac{x + 1}{x + 2}$ (vaut $\\frac{1}{2}$, mais $f\'/g\' = 1$)',
              it: '$\\lim_{x \\to 0} \\frac{x + 1}{x + 2}$ (vale $\\frac{1}{2}$, ma $f\'/g\' = 1$)'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Bei $x=0$ steht $\\frac{1}{2}$ — kein unbestimmter Ausdruck $0/0$, daher ist L’Hôpital ungültig!',
              en: 'Correct! At $x=0$ we get $\\frac{1}{2}$ — not an indeterminate $0/0$ form, so L’Hôpital is invalid!',
              fr: 'Exact ! En $x=0$ on obtient $\\frac{1}{2}$ — pas une forme indéterminée $0/0$, donc L’Hôpital ne s\'applique pas !',
              it: 'Esatto! In $x=0$ si ottiene $\\frac{1}{2}$ — non è una forma indeterminata $0/0$, quindi L’Hôpital non si applica!'
            }
          },
          {
            id: 'b',
            text: {
              de: '$\\lim_{x \\to 0} \\frac{\\sin x}{x}$',
              en: '$\\lim_{x \\to 0} \\frac{\\sin x}{x}$',
              fr: '$\\lim_{x \\to 0} \\frac{\\sin x}{x}$',
              it: '$\\lim_{x \\to 0} \\frac{\\sin x}{x}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Hier liegt $0/0$ vor und $\\lim \\frac{\\cos x}{1} = 1$ ist korrekt.',
              en: 'Here we do have $0/0$ and $\\lim \\frac{\\cos x}{1} = 1$ is correct.',
              fr: 'Ici on a bien $0/0$ et $\\lim \\frac{\\cos x}{1} = 1$ est correct.',
              it: 'Qui si ha effettivamente $0/0$ e $\\lim \\frac{\\cos x}{1} = 1$ è corretto.'
            }
          }
        ]
      },
      {
        id: 'deriv_lim',
        hypothesisLabel: {
          de: 'Existenz von $\\lim f\'/g\'$',
          en: 'Existence of $\\lim f\'/g\'$',
          fr: 'Existence de $\\lim f\'/g\'$',
          it: 'Esistenza di $\\lim f\'/g\'$'
        },
        prompt: {
          de: 'Für welches Beispiel existiert $\\lim_{x \\to \\infty} \\frac{f(x)}{g(x)}$, obwohl $\\lim_{x \\to \\infty} \\frac{f\'(x)}{g\'(x)}$ NICHT existiert?',
          en: 'For which example does $\\lim_{x \\to \\infty} \\frac{f(x)}{g(x)}$ exist even though $\\lim_{x \\to \\infty} \\frac{f\'(x)}{g\'(x)}$ does NOT exist?',
          fr: 'Pour quel exemple $\\lim_{x \\to \\infty} \\frac{f(x)}{g(x)}$ existe-t-elle alors que $\\lim_{x \\to \\infty} \\frac{f\'(x)}{g\'(x)}$ n\'existe PAS ?',
          it: 'Per quale esempio esiste $\\lim_{x \\to \\infty} \\frac{f(x)}{g(x)}$ anche se $\\lim_{x \\to \\infty} \\frac{f\'(x)}{g\'(x)}$ NON esiste?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$\\frac{x + \\sin x}{x}$ für $x \\to \\infty$',
              en: '$\\frac{x + \\sin x}{x}$ as $x \\to \\infty$',
              fr: '$\\frac{x + \\sin x}{x}$ quand $x \\to \\infty$',
              it: '$\\frac{x + \\sin x}{x}$ per $x \\to \\infty$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $\\frac{x + \\sin x}{x} = 1 + \\frac{\\sin x}{x} \\to 1$, aber $\\frac{f\'(x)}{g\'(x)} = 1 + \\cos x$ oszilliert ohne Grenzwert.',
              en: 'Correct! $\\frac{x + \\sin x}{x} = 1 + \\frac{\\sin x}{x} \\to 1$, yet $\\frac{f\'(x)}{g\'(x)} = 1 + \\cos x$ oscillates with no limit.',
              fr: 'Exact ! $\\frac{x + \\sin x}{x} = 1 + \\frac{\\sin x}{x} \\to 1$, mais $\\frac{f\'(x)}{g\'(x)} = 1 + \\cos x$ oscille sans limite.',
              it: 'Esatto! $\\frac{x + \\sin x}{x} = 1 + \\frac{\\sin x}{x} \\to 1$, ma $\\frac{f\'(x)}{g\'(x)} = 1 + \\cos x$ oscilla senza limite.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$\\frac{e^x}{x}$ für $x \\to \\infty$',
              en: '$\\frac{e^x}{x}$ as $x \\to \\infty$',
              fr: '$\\frac{e^x}{x}$ quand $x \\to \\infty$',
              it: '$\\frac{e^x}{x}$ per $x \\to \\infty$'
            },
            isCorrect: false,
            explanation: {
              de: 'Hier existiert $\\lim e^x / 1 = +\\infty$ sehr wohl.',
              en: 'Here $\\lim e^x / 1 = +\\infty$ does exist.',
              fr: 'Ici $\\lim e^x / 1 = +\\infty$ existe bien.',
              it: 'Qui $\\lim e^x / 1 = +\\infty$ esiste eccome.'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_ana_riemann_ftc',
    courseId: 'trivial_analysis1_v1',
    cardId: 'ana_thm_ftc',
    chapterRef: 'Ch. 8',
    theoremTitle: {
      de: 'Hauptsatz der Integralrechnung & Vertauschung',
      en: 'Fundamental Theorem of Calculus & Limit Interchange',
      fr: 'Théorème fondamental du calcul & interversion limite-intégrale',
      it: 'Teorema fondamentale del calcolo & scambio limite-integrale'
    },
    theoremStatement: {
      de: 'Ist $f : [a; b] \\to \\mathbb{R}$ stetig, so ist $F(x) = \\int_a^x f(t)\\,dt$ differenzierbar mit $F\'(x) = f(x)$. Konvergiert $f_n \\to f$ gleichmässig auf $[a; b]$, so gilt $\\lim \\int_a^b f_n = \\int_a^b f$.',
      en: 'If $f : [a; b] \\to \\mathbb{R}$ is continuous, then $F(x) = \\int_a^x f(t)\\,dt$ is differentiable with $F\'(x) = f(x)$. If $f_n \\to f$ uniformly on $[a; b]$, then $\\lim \\int_a^b f_n = \\int_a^b f$.',
      fr: 'Si $f : [a; b] \\to \\mathbb{R}$ est continue, alors $F(x) = \\int_a^x f(t)\\,dt$ est dérivable avec $F\'(x) = f(x)$. Si $f_n \\to f$ uniformément sur $[a; b]$, alors $\\lim \\int_a^b f_n = \\int_a^b f$.',
      it: 'Se $f : [a; b] \\to \\mathbb{R}$ è continua, allora $F(x) = \\int_a^x f(t)\\,dt$ è derivabile con $F\'(x) = f(x)$. Se $f_n \\to f$ uniformemente su $[a; b]$, allora $\\lim \\int_a^b f_n = \\int_a^b f$.'
    },
    hypotheses: [
      {
        id: 'cont_ftc',
        hypothesisLabel: {
          de: '$f$ stetig (beim Hauptsatz)',
          en: '$f$ continuous (for FTC)',
          fr: '$f$ continue (pour le TFC)',
          it: '$f$ continua (per il TFC)'
        },
        prompt: {
          de: 'Ohne Stetigkeit von $f$: Für welches integrierbare $f$ auf $[-1; 1]$ ist $F(x) = \\int_{-1}^x f(t)\\,dt$ bei $x = 0$ NICHT differenzierbar?',
          en: 'Without continuity of $f$: for which integrable $f$ on $[-1; 1]$ is $F(x) = \\int_{-1}^x f(t)\\,dt$ NOT differentiable at $x = 0$?',
          fr: 'Sans continuité de $f$ : pour quelle fonction intégrable $f$ sur $[-1; 1]$ l\'intégrale $F(x) = \\int_{-1}^x f(t)\\,dt$ n\'est-elle PAS dérivable en $x = 0$ ?',
          it: 'Senza continuità di $f$: per quale funzione integrabile $f$ su $[-1; 1]$ la funzione integrale $F(x) = \\int_{-1}^x f(t)\\,dt$ NON è derivabile in $x = 0$?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$f(t) = -1$ für $t < 0$ und $f(t) = 1$ für $t \\ge 0$ (dann $F(x) = |x| - 1$)',
              en: '$f(t) = -1$ for $t < 0$ and $f(t) = 1$ for $t \\ge 0$ (then $F(x) = |x| - 1$)',
              fr: '$f(t) = -1$ pour $t < 0$ et $f(t) = 1$ pour $t \\ge 0$ (alors $F(x) = |x| - 1$)',
              it: '$f(t) = -1$ per $t < 0$ e $f(t) = 1$ per $t \\ge 0$ (allora $F(x) = |x| - 1$)'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $F(x) = |x| - 1$ ist zwar stetig, hat aber am Sprung von $f$ bei $x = 0$ einen Knick.',
              en: 'Correct! $F(x) = |x| - 1$ is continuous, but has a corner at the jump of $f$ at $x = 0$.',
              fr: 'Exact ! $F(x) = |x| - 1$ est continue, mais présente un point anguleux au saut de $f$ en $x = 0$.',
              it: 'Esatto! $F(x) = |x| - 1$ è continua, ma presenta un punto angoloso in corrispondenza del salto di $f$ in $x = 0$.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$f(t) = |t|$',
              en: '$f(t) = |t|$',
              fr: '$f(t) = |t|$',
              it: '$f(t) = |t|$'
            },
            isCorrect: false,
            explanation: {
              de: '$f(t) = |t|$ ist stetig, daher ist $F(x) = \\frac{1}{2} x |x| + \\frac{1}{2}$ überall differenzierbar!',
              en: '$f(t) = |t|$ is continuous, so $F(x) = \\frac{1}{2} x |x| + \\frac{1}{2}$ is differentiable everywhere!',
              fr: '$f(t) = |t|$ est continue, donc $F(x) = \\frac{1}{2} x |x| + \\frac{1}{2}$ est dérivable partout !',
              it: '$f(t) = |t|$ è continua, quindi $F(x) = \\frac{1}{2} x |x| + \\frac{1}{2}$ è derivabile ovunque!'
            }
          }
        ]
      },
      {
        id: 'unif_int',
        hypothesisLabel: {
          de: 'Gleichmässige Konvergenz (bei $\\lim \\int = \\int \\lim$)',
          en: 'Uniform convergence (for $\\lim \\int = \\int \\lim$)',
          fr: 'Convergence uniforme (pour $\\lim \\int = \\int \\lim$)',
          it: 'Convergenza uniforme (per $\\lim \\int = \\int \\lim$)'
        },
        prompt: {
          de: 'Welche Funktionenfolge $f_n : [0; 1] \\to \\mathbb{R}$ konvergiert punktweise gegen $0$, hat aber $\\int_0^1 f_n(x)\\,dx = 1$ für alle $n$?',
          en: 'Which sequence of functions $f_n : [0; 1] \\to \\mathbb{R}$ converges pointwise to $0$, yet satisfies $\\int_0^1 f_n(x)\\,dx = 1$ for all $n$?',
          fr: 'Quelle suite de fonctions $f_n : [0; 1] \\to \\mathbb{R}$ converge simplement vers $0$ tout en vérifiant $\\int_0^1 f_n(x)\\,dx = 1$ pour tout $n$ ?',
          it: 'Quale successione di funzioni $f_n : [0; 1] \\to \\mathbb{R}$ converge puntualmente a $0$, ma soddisfa $\\int_0^1 f_n(x)\\,dx = 1$ per ogni $n$?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: 'Wandernder/schmaler Zelt-Peak der Breite $2/n$ und Höhe $n$ auf $[0; 2/n]$',
              en: 'Narrow tent spike of width $2/n$ and height $n$ on $[0; 2/n]$',
              fr: 'Pic triangulaire étroit de largeur $2/n$ et de hauteur $n$ sur $[0; 2/n]$',
              it: 'Picco triangolare stretto di larghezza $2/n$ e altezza $n$ su $[0; 2/n]$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Für jedes $x \\in [0; 1]$ ist $f_n(x) = 0$ ab $n > 2/x$, aber die Dreiecksfläche bleibt $\\frac{1}{2} \\cdot \\frac{2}{n} \\cdot n = 1 \\ne 0$.',
              en: 'Correct! For every $x \\in [0; 1]$, $f_n(x) = 0$ once $n > 2/x$, yet the triangle area stays $\\frac{1}{2} \\cdot \\frac{2}{n} \\cdot n = 1 \\ne 0$.',
              fr: 'Exact ! Pour tout $x \\in [0; 1]$, $f_n(x) = 0$ dès que $n > 2/x$, mais l\'aire du triangle reste $\\frac{1}{2} \\cdot \\frac{2}{n} \\cdot n = 1 \\ne 0$.',
              it: 'Esatto! Per ogni $x \\in [0; 1]$ si ha $f_n(x) = 0$ appena $n > 2/x$, ma l\'area del triangolo resta $\\frac{1}{2} \\cdot \\frac{2}{n} \\cdot n = 1 \\ne 0$.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$f_n(x) = x^n$ auf $[0; 1]$',
              en: '$f_n(x) = x^n$ on $[0; 1]$',
              fr: '$f_n(x) = x^n$ sur $[0; 1]$',
              it: '$f_n(x) = x^n$ su $[0; 1]$'
            },
            isCorrect: false,
            explanation: {
              de: 'Hier gilt $\\int_0^1 x^n\\,dx = \\frac{1}{n+1} \\to 0 = \\int_0^1 0\\,dx$, also zufällig kein Gegenbeispiel für die Integralvertauschung!',
              en: 'Here $\\int_0^1 x^n\\,dx = \\frac{1}{n+1} \\to 0 = \\int_0^1 0\\,dx$, so it happens not to break limit-integral interchange!',
              fr: 'Ici $\\int_0^1 x^n\\,dx = \\frac{1}{n+1} \\to 0 = \\int_0^1 0\\,dx$, ce n\'est donc pas un contre-exemple à l\'interversion !',
              it: 'Qui $\\int_0^1 x^n\\,dx = \\frac{1}{n+1} \\to 0 = \\int_0^1 0\\,dx$, quindi per caso non viola lo scambio limite-integrale!'
            }
          }
        ]
      }
    ]
  },

  // ======================== LINEARE ALGEBRA I (EXPANSION) ========================
  {
    id: 'ce_la_subspace',
    courseId: 'trivial_linalg1_v1',
    cardId: 'la_def_vs',
    chapterRef: 'Ch. 2a',
    theoremTitle: {
      de: 'Untervektorraum-Kriterium',
      en: 'Subspace Criterion',
      fr: 'Critère de sous-espace vectoriel',
      it: 'Criterio di sottospazio vettoriale'
    },
    theoremStatement: {
      de: 'Eine Teilmenge $U \\subseteq V$ ist genau dann ein Untervektorraum, wenn $0 \\in U$, $U + U \\subseteq U$ und $K \\cdot U \\subseteq U$.',
      en: 'A subset $U \\subseteq V$ is a subspace if and only if $0 \\in U$, $U + U \\subseteq U$, and $K \\cdot U \\subseteq U$.',
      fr: 'Une partie $U \\subseteq V$ est un sous-espace vectoriel si et seulement si $0 \\in U$, $U + U \\subseteq U$ et $K \\cdot U \\subseteq U$.',
      it: 'Un sottoinsieme $U \\subseteq V$ è un sottospazio vettoriale se e solo se $0 \\in U$, $U + U \\subseteq U$ e $K \\cdot U \\subseteq U$.'
    },
    hypotheses: [
      {
        id: 'add_closed',
        hypothesisLabel: {
          de: 'Abgeschlossenheit unter Addition',
          en: 'Closure under addition',
          fr: 'Stabilité par addition',
          it: 'Chiusura rispetto all\'addizione'
        },
        prompt: {
          de: 'Welche Teilmenge $U \\subseteq \\mathbb{R}^2$ enthält $0$ und ist unter Skalarmultiplikation abgeschlossen, aber KEIN Unterraum?',
          en: 'Which subset $U \\subseteq \\mathbb{R}^2$ contains $0$ and is closed under scalar multiplication, yet is NOT a subspace?',
          fr: 'Quelle partie $U \\subseteq \\mathbb{R}^2$ contient $0$ et est stable par multiplication scalaire, sans être un sous-espace ?',
          it: 'Quale sottoinsieme $U \\subseteq \\mathbb{R}^2$ contiene $0$ ed è chiuso rispetto alla moltiplicazione scalare, ma NON è un sottospazio?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$U = \\{(x, y) \\in \\mathbb{R}^2 : xy = 0\\}$ (Vereinigung der beiden Koordinatenachsen)',
              en: '$U = \\{(x, y) \\in \\mathbb{R}^2 : xy = 0\\}$ (union of the two coordinate axes)',
              fr: '$U = \\{(x, y) \\in \\mathbb{R}^2 : xy = 0\\}$ (réunion des deux axes de coordonnées)',
              it: '$U = \\{(x, y) \\in \\mathbb{R}^2 : xy = 0\\}$ (unione dei due assi coordinati)'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $(1, 0) \\in U$ und $(0, 1) \\in U$, aber $(1, 0) + (0, 1) = (1, 1) \\notin U$.',
              en: 'Correct! $(1, 0) \\in U$ and $(0, 1) \\in U$, yet $(1, 0) + (0, 1) = (1, 1) \\notin U$.',
              fr: 'Exact ! $(1, 0) \\in U$ et $(0, 1) \\in U$, mais $(1, 0) + (0, 1) = (1, 1) \\notin U$.',
              it: 'Esatto! $(1, 0) \\in U$ e $(0, 1) \\in U$, ma $(1, 0) + (0, 1) = (1, 1) \\notin U$.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$U = \\{(x, y) \\in \\mathbb{R}^2 : x + 2y = 0\\}$',
              en: '$U = \\{(x, y) \\in \\mathbb{R}^2 : x + 2y = 0\\}$',
              fr: '$U = \\{(x, y) \\in \\mathbb{R}^2 : x + 2y = 0\\}$',
              it: '$U = \\{(x, y) \\in \\mathbb{R}^2 : x + 2y = 0\\}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Das ist der Kern einer linearen Abbildung, also ein echter 1-dimensionaler Unterraum.',
              en: 'This is the kernel of a linear map, hence a genuine 1-dimensional subspace.',
              fr: 'C\'est le noyau d\'une application linéaire, donc un véritable sous-espace de dimension 1.',
              it: 'Questo è il nucleo di un\'applicazione lineare, dunque un autentico sottospazio di dimensione 1.'
            }
          }
        ]
      },
      {
        id: 'scalar_closed',
        hypothesisLabel: {
          de: 'Abgeschlossenheit unter Skalarmultiplikation',
          en: 'Closure under scalar multiplication',
          fr: 'Stabilité par multiplication scalaire',
          it: 'Chiusura rispetto alla moltiplicazione scalare'
        },
        prompt: {
          de: 'Welche Teilmenge von $\\mathbb{R}^2$ enthält $0$ und ist unter Addition abgeschlossen, aber KEIN $\\mathbb{R}$-Untervektorraum?',
          en: 'Which subset of $\\mathbb{R}^2$ contains $0$ and is closed under addition, yet is NOT an $\\mathbb{R}$-subspace?',
          fr: 'Quelle partie de $\\mathbb{R}^2$ contient $0$ et est stable par addition, sans être un $\\mathbb{R}$-sous-espace vectoriel ?',
          it: 'Quale sottoinsieme di $\\mathbb{R}^2$ contiene $0$ ed è chiuso rispetto all\'addizione, ma NON è un $\\mathbb{R}$-sottospazio vettoriale?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$U = \\mathbb{Z}^2$ (oder der erste Quadrant $\\mathbb{R}_{\\ge 0}^2$)',
              en: '$U = \\mathbb{Z}^2$ (or the first quadrant $\\mathbb{R}_{\\ge 0}^2$)',
              fr: '$U = \\mathbb{Z}^2$ (ou le premier quadrant $\\mathbb{R}_{\\ge 0}^2$)',
              it: '$U = \\mathbb{Z}^2$ (oppure il primo quadrante $\\mathbb{R}_{\\ge 0}^2$)'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $(1, 0) \\in \\mathbb{Z}^2$, aber $\\frac{1}{2}(1, 0) \\notin \\mathbb{Z}^2$ (und im ersten Quadranten scheitert $(-1)\\cdot (1, 0)$).',
              en: 'Correct! $(1, 0) \\in \\mathbb{Z}^2$, yet $\\frac{1}{2}(1, 0) \\notin \\mathbb{Z}^2$ (and in the first quadrant, $(-1)\\cdot (1, 0)$ fails).',
              fr: 'Exact ! $(1, 0) \\in \\mathbb{Z}^2$, mais $\\frac{1}{2}(1, 0) \\notin \\mathbb{Z}^2$ (et dans le premier quadrant, $(-1)\\cdot (1, 0)$ échoue).',
              it: 'Esatto! $(1, 0) \\in \\mathbb{Z}^2$, ma $\\frac{1}{2}(1, 0) \\notin \\mathbb{Z}^2$ (e nel primo quadrante fallisce $(-1)\\cdot (1, 0)$).'
            }
          },
          {
            id: 'b',
            text: {
              de: '$U = \\{(0, 0)\\}$',
              en: '$U = \\{(0, 0)\\}$',
              fr: '$U = \\{(0, 0)\\}$',
              it: '$U = \\{(0, 0)\\}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Der Nullraum $\\{0\\}$ ist stets ein gültiger Untervektorraum.',
              en: 'The zero space $\\{0\\}$ is always a valid subspace.',
              fr: 'L\'espace nul $\\{0\\}$ est toujours un sous-espace vectoriel valide.',
              it: 'Lo spazio nullo $\\{0\\}$ è sempre un sottospazio vettoriale valido.'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_la_rank_nullity',
    courseId: 'trivial_linalg1_v1',
    cardId: 'la_thm_bij_crit',
    chapterRef: 'Ch. 2b',
    theoremTitle: {
      de: 'Bijektivitäts-Äquivalenz bei $\\dim V = \\dim W$',
      en: 'Bijectivity Equivalence when $\\dim V = \\dim W$',
      fr: 'Équivalence de bijectivité lorsque $\\dim V = \\dim W$',
      it: 'Equivalenza di biiettività per $\\dim V = \\dim W$'
    },
    theoremStatement: {
      de: 'Für eine lineare Abbildung $f : V \\to W$ zwischen endlichdimensionalen Vektorräumen mit $\\dim V = \\dim W < \\infty$ gilt: $f$ injektiv $\\iff f$ surjektiv $\\iff f$ bijektiv.',
      en: 'For a linear map $f : V \\to W$ between finite-dimensional vector spaces with $\\dim V = \\dim W < \\infty$: $f$ injective $\\iff f$ surjective $\\iff f$ bijective.',
      fr: 'Pour une application linéaire $f : V \\to W$ entre espaces de dimension finie avec $\\dim V = \\dim W < \\infty$ : $f$ injective $\\iff f$ surjective $\\iff f$ bijective.',
      it: 'Per un\'applicazione lineare $f : V \\to W$ tra spazi vettoriali di dimensione finita con $\\dim V = \\dim W < \\infty$ vale: $f$ iniettiva $\\iff f$ suriettiva $\\iff f$ biiettiva.'
    },
    hypotheses: [
      {
        id: 'finite_dim',
        hypothesisLabel: {
          de: 'Endlichdimensional ($\\dim V < \\infty$)',
          en: 'Finite-dimensional ($\\dim V < \\infty$)',
          fr: 'Dimension finie ($\\dim V < \\infty$)',
          it: 'Dimensione finita ($\\dim V < \\infty$)'
        },
        prompt: {
          de: 'Im unendlichdimensionalen Polynomraum $K[T]$: Welcher Endomorphismus ist injektiv, aber NICHT surjektiv?',
          en: 'In the infinite-dimensional polynomial space $K[T]$: which endomorphism is injective yet NOT surjective?',
          fr: 'Dans l\'espace de dimension infinie $K[T]$ : quel endomorphisme est injectif mais NON surjectif ?',
          it: 'Nello spazio dei polinomi di dimensione infinita $K[T]$: quale endomorfismo è iniettivo ma NON suriettivo?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: 'Multiplikation mit $T$: $f(p) = T \\cdot p$',
              en: 'Multiplication by $T$: $f(p) = T \\cdot p$',
              fr: 'Multiplication par $T$ : $f(p) = T \\cdot p$',
              it: 'Moltiplicazione per $T$: $f(p) = T \\cdot p$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $\\ker(f) = \\{0\\}$ (injektiv), aber das konstante Polynom $1$ liegt nicht in $\\operatorname{im}(f)$.',
              en: 'Correct! $\\ker(f) = \\{0\\}$ (injective), yet the constant polynomial $1$ does not lie in $\\operatorname{im}(f)$.',
              fr: 'Exact ! $\\ker(f) = \\{0\\}$ (injectif), mais le polynôme constant $1$ n\'appartient pas à $\\operatorname{im}(f)$.',
              it: 'Esatto! $\\ker(f) = \\{0\\}$ (iniettivo), ma il polinomio costante $1$ non appartiene a $\\operatorname{im}(f)$.'
            }
          },
          {
            id: 'b',
            text: {
              de: 'Identität $\\operatorname{id}_{K[T]}$',
              en: 'Identity $\\operatorname{id}_{K[T]}$',
              fr: 'Identité $\\operatorname{id}_{K[T]}$',
              it: 'Identità $\\operatorname{id}_{K[T]}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Die Identität ist immer bijektiv.',
              en: 'The identity is always bijective.',
              fr: 'L\'identité est toujours bijective.',
              it: 'L\'identità è sempre biiettiva.'
            }
          }
        ]
      },
      {
        id: 'equal_dim',
        hypothesisLabel: {
          de: '$\\dim V = \\dim W$',
          en: '$\\dim V = \\dim W$',
          fr: '$\\dim V = \\dim W$',
          it: '$\\dim V = \\dim W$'
        },
        prompt: {
          de: 'Ohne gleiche Dimension: Welche lineare Abbildung zwischen endlichdimensionalen Räumen ist injektiv, aber nicht surjektiv?',
          en: 'Without equal dimension: which linear map between finite-dimensional spaces is injective but not surjective?',
          fr: 'Sans égalité des dimensions : quelle application linéaire en dimension finie est injective mais non surjective ?',
          it: 'Senza uguaglianza delle dimensioni: quale applicazione lineare tra spazi di dimensione finita è iniettiva ma non suriettiva?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$f : \\mathbb{R}^2 \\to \\mathbb{R}^3,\\; (x, y) \\mapsto (x, y, 0)$',
              en: '$f : \\mathbb{R}^2 \\to \\mathbb{R}^3,\\; (x, y) \\mapsto (x, y, 0)$',
              fr: '$f : \\mathbb{R}^2 \\to \\mathbb{R}^3,\\; (x, y) \\mapsto (x, y, 0)$',
              it: '$f : \\mathbb{R}^2 \\to \\mathbb{R}^3,\\; (x, y) \\mapsto (x, y, 0)$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $\\ker(f) = \\{0\\}$, aber $\\dim \\operatorname{im}(f) = 2 < 3 = \\dim \\mathbb{R}^3$.',
              en: 'Correct! $\\ker(f) = \\{0\\}$, yet $\\dim \\operatorname{im}(f) = 2 < 3 = \\dim \\mathbb{R}^3$.',
              fr: 'Exact ! $\\ker(f) = \\{0\\}$, mais $\\dim \\operatorname{im}(f) = 2 < 3 = \\dim \\mathbb{R}^3$.',
              it: 'Esatto! $\\ker(f) = \\{0\\}$, ma $\\dim \\operatorname{im}(f) = 2 < 3 = \\dim \\mathbb{R}^3$.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$f : \\mathbb{R}^2 \\to \\mathbb{R}^2,\\; (x, y) \\mapsto (x + y, x - y)$',
              en: '$f : \\mathbb{R}^2 \\to \\mathbb{R}^2,\\; (x, y) \\mapsto (x + y, x - y)$',
              fr: '$f : \\mathbb{R}^2 \\to \\mathbb{R}^2,\\; (x, y) \\mapsto (x + y, x - y)$',
              it: '$f : \\mathbb{R}^2 \\to \\mathbb{R}^2,\\; (x, y) \\mapsto (x + y, x - y)$'
            },
            isCorrect: false,
            explanation: {
              de: 'Hier ist $\\dim V = \\dim W = 2$ und $\\det = -2 \\ne 0$, also bijektiv.',
              en: 'Here $\\dim V = \\dim W = 2$ and $\\det = -2 \\ne 0$, so it is bijective.',
              fr: 'Ici $\\dim V = \\dim W = 2$ et $\\det = -2 \\ne 0$, donc elle est bijective.',
              it: 'Qui $\\dim V = \\dim W = 2$ e $\\det = -2 \\ne 0$, quindi è biiettiva.'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_la_det_mult',
    courseId: 'trivial_linalg1_v1',
    cardId: 'la_thm_det_mult',
    chapterRef: 'Ch. 3',
    theoremTitle: {
      de: 'Multiplikativität vs. Additivität der Determinante',
      en: 'Multiplicativity vs. Additivity of the Determinant',
      fr: 'Multiplicativité vs. additivité du déterminant',
      it: 'Moltiplicatività vs. additività del determinante'
    },
    theoremStatement: {
      de: 'Für $A, B \\in \\mathrm{M}_n(K)$ gilt $\\det(AB) = \\det(A)\\det(B)$ — aber im Allgemeinen NICHT $\\det(A + B) = \\det(A) + \\det(B)$ und NICHT $\\det(\\lambda A) = \\lambda \\det(A)$.',
      en: 'For $A, B \\in \\mathrm{M}_n(K)$ we have $\\det(AB) = \\det(A)\\det(B)$ — but in general NOT $\\det(A + B) = \\det(A) + \\det(B)$ and NOT $\\det(\\lambda A) = \\lambda \\det(A)$.',
      fr: 'Pour $A, B \\in \\mathrm{M}_n(K)$ on a $\\det(AB) = \\det(A)\\det(B)$ — mais en général PAS $\\det(A + B) = \\det(A) + \\det(B)$ ni $\\det(\\lambda A) = \\lambda \\det(A)$.',
      it: 'Per $A, B \\in \\mathrm{M}_n(K)$ vale $\\det(AB) = \\det(A)\\det(B)$ — ma in generale NON vale $\\det(A + B) = \\det(A) + \\det(B)$ né $\\det(\\lambda A) = \\lambda \\det(A)$.'
    },
    hypotheses: [
      {
        id: 'det_add',
        hypothesisLabel: {
          de: 'Fehlschluss: $\\det(A + B) = \\det(A) + \\det(B)$',
          en: 'Fallacy: $\\det(A + B) = \\det(A) + \\det(B)$',
          fr: 'Erreur : $\\det(A + B) = \\det(A) + \\det(B)$',
          it: 'Fallacia: $\\det(A + B) = \\det(A) + \\det(B)$'
        },
        prompt: {
          de: 'Welches Paar in $\\mathrm{M}_2(\\mathbb{R})$ widerlegt $\\det(A + B) = \\det(A) + \\det(B)$ sofort?',
          en: 'Which pair in $\\mathrm{M}_2(\\mathbb{R})$ immediately disproves $\\det(A + B) = \\det(A) + \\det(B)$?',
          fr: 'Quelle paire dans $\\mathrm{M}_2(\\mathbb{R})$ réfute immédiatement $\\det(A + B) = \\det(A) + \\det(B)$ ?',
          it: 'Quale coppia in $\\mathrm{M}_2(\\mathbb{R})$ confuta immediatamente $\\det(A + B) = \\det(A) + \\det(B)$?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$A = E_2,\\; B = -E_2$ (hier $\\det(A+B) = 0 \\ne 1 + 1 = 2$)',
              en: '$A = E_2,\\; B = -E_2$ (here $\\det(A+B) = 0 \\ne 1 + 1 = 2$)',
              fr: '$A = E_2,\\; B = -E_2$ (ici $\\det(A+B) = 0 \\ne 1 + 1 = 2$)',
              it: '$A = E_2,\\; B = -E_2$ (qui $\\det(A+B) = 0 \\ne 1 + 1 = 2$)'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $\\det(E_2) = 1$ und $\\det(-E_2) = (-1)^2 = 1$, aber $\\det(E_2 - E_2) = \\det(0) = 0 \\ne 2$.',
              en: 'Correct! $\\det(E_2) = 1$ and $\\det(-E_2) = (-1)^2 = 1$, yet $\\det(E_2 - E_2) = \\det(0) = 0 \\ne 2$.',
              fr: 'Exact ! $\\det(E_2) = 1$ et $\\det(-E_2) = (-1)^2 = 1$, mais $\\det(E_2 - E_2) = \\det(0) = 0 \\ne 2$.',
              it: 'Esatto! $\\det(E_2) = 1$ e $\\det(-E_2) = (-1)^2 = 1$, ma $\\det(E_2 - E_2) = \\det(0) = 0 \\ne 2$.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$A = E_2,\\; B = 0$',
              en: '$A = E_2,\\; B = 0$',
              fr: '$A = E_2,\\; B = 0$',
              it: '$A = E_2,\\; B = 0$'
            },
            isCorrect: false,
            explanation: {
              de: 'Mit $B = 0$ stimmt die Gleichung zufällig ($1 = 1 + 0$).',
              en: 'With $B = 0$ the equation holds by coincidence ($1 = 1 + 0$).',
              fr: 'Avec $B = 0$ l\'égalité est vraie par hasard ($1 = 1 + 0$).',
              it: 'Con $B = 0$ l\'uguaglianza vale per caso ($1 = 1 + 0$).'
            }
          }
        ]
      },
      {
        id: 'det_scalar',
        hypothesisLabel: {
          de: 'Fehlschluss: $\\det(\\lambda A) = \\lambda \\det(A)$',
          en: 'Fallacy: $\\det(\\lambda A) = \\lambda \\det(A)$',
          fr: 'Erreur : $\\det(\\lambda A) = \\lambda \\det(A)$',
          it: 'Fallacia: $\\det(\\lambda A) = \\lambda \\det(A)$'
        },
        prompt: {
          de: 'Für $n = 3$ und $\\lambda = 2$: Wie lautet $\\det(2 E_3)$ tatsächlich?',
          en: 'For $n = 3$ and $\\lambda = 2$: what is $\\det(2 E_3)$ actually equal to?',
          fr: 'Pour $n = 3$ et $\\lambda = 2$ : que vaut réellement $\\det(2 E_3)$ ?',
          it: 'Per $n = 3$ e $\\lambda = 2$: quanto vale effettivamente $\\det(2 E_3)$?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$\\det(2 E_3) = 2^3 = 8 \\ne 2$',
              en: '$\\det(2 E_3) = 2^3 = 8 \\ne 2$',
              fr: '$\\det(2 E_3) = 2^3 = 8 \\ne 2$',
              it: '$\\det(2 E_3) = 2^3 = 8 \\ne 2$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! Da $\\det$ multilinear in allen $n$ Zeilen/Spalten ist, gilt $\\det(\\lambda A) = \\lambda^n \\det(A)$.',
              en: 'Correct! Since $\\det$ is multilinear in all $n$ rows/columns, $\\det(\\lambda A) = \\lambda^n \\det(A)$.',
              fr: 'Exact ! Comme $\\det$ est multilinéaire en les $n$ lignes/colonnes, on a $\\det(\\lambda A) = \\lambda^n \\det(A)$.',
              it: 'Esatto! Poiché $\\det$ è multilineare in tutte le $n$ righe/colonne, vale $\\det(\\lambda A) = \\lambda^n \\det(A)$.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$\\det(2 E_3) = 6$',
              en: '$\\det(2 E_3) = 6$',
              fr: '$\\det(2 E_3) = 6$',
              it: '$\\det(2 E_3) = 6$'
            },
            isCorrect: false,
            explanation: {
              de: 'Es wird multipliziert ($2 \\cdot 2 \\cdot 2 = 8$), nicht addiert ($2+2+2$).',
              en: 'We multiply ($2 \\cdot 2 \\cdot 2 = 8$), not add ($2+2+2$).',
              fr: 'On multiplie ($2 \\cdot 2 \\cdot 2 = 8$), on n\'additionne pas ($2+2+2$).',
              it: 'Si moltiplica ($2 \\cdot 2 \\cdot 2 = 8$), non si somma ($2+2+2$).'
            }
          }
        ]
      }
    ]
  },
  {
    id: 'ce_la_eigen_geom',
    courseId: 'trivial_linalg1_v1',
    cardId: 'la_thm_4_3',
    chapterRef: 'Ch. 4',
    theoremTitle: {
      de: 'Existenz von Eigenwerten & Trigonalisierbarkeit',
      en: 'Existence of Eigenvalues & Triangularizability',
      fr: 'Existence de valeurs propres & trigonalisabilité',
      it: 'Esistenza di autovalori & triangolarizzabilità'
    },
    theoremStatement: {
      de: 'Über einem algebraisch abgeschlossenen Körper (wie $\\mathbb{C}$) zerfällt $P_A(T)$ vollständig in Linearfaktoren, daher besitzt jedes $A \\in \\mathrm{M}_n(\\mathbb{C})$ mindestens einen Eigenwert und ist trigonalisierbar.',
      en: 'Over an algebraically closed field (like $\\mathbb{C}$), $P_A(T)$ splits completely into linear factors, so every $A \\in \\mathrm{M}_n(\\mathbb{C})$ has at least one eigenvalue and is triangularizable.',
      fr: 'Sur un corps algébriquement clos (comme $\\mathbb{C}$), $P_A(T)$ est scindé en facteurs linéaires, donc toute matrice $A \\in \\mathrm{M}_n(\\mathbb{C})$ possède au moins une valeur propre et est trigonalisable.',
      it: 'Su un campo algebricamente chiuso (come $\\mathbb{C}$), $P_A(T)$ si spezza completamente in fattori lineari, quindi ogni $A \\in \\mathrm{M}_n(\\mathbb{C})$ possiede almeno un autovalore ed è triangolarizzabile.'
    },
    hypotheses: [
      {
        id: 'alg_closed',
        hypothesisLabel: {
          de: 'Algebraisch abgeschlossener Körper ($\\mathbb{C}$ statt $\\mathbb{R}$)',
          en: 'Algebraically closed field ($\\mathbb{C}$ instead of $\\mathbb{R}$)',
          fr: 'Corps algébriquement clos ($\\mathbb{C}$ au lieu de $\\mathbb{R}$)',
          it: 'Campo algebricamente chiuso ($\\mathbb{C}$ invece di $\\mathbb{R}$)'
        },
        prompt: {
          de: 'Welche Matrix in $\\mathrm{M}_2(\\mathbb{R})$ hat KEINEN reellen Eigenwert?',
          en: 'Which matrix in $\\mathrm{M}_2(\\mathbb{R})$ has NO real eigenvalue?',
          fr: 'Quelle matrice dans $\\mathrm{M}_2(\\mathbb{R})$ n\'a AUCUNE valeur propre réelle ?',
          it: 'Quale matrice in $\\mathrm{M}_2(\\mathbb{R})$ NON ha alcun autovalore reale?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$A = \\begin{pmatrix} 0 & -1 \\\\ 1 & 0 \\end{pmatrix}$ ($90^\\circ$-Drehung, $P_A(T) = T^2 + 1$)',
              en: '$A = \\begin{pmatrix} 0 & -1 \\\\ 1 & 0 \\end{pmatrix}$ ($90^\\circ$ rotation, $P_A(T) = T^2 + 1$)',
              fr: '$A = \\begin{pmatrix} 0 & -1 \\\\ 1 & 0 \\end{pmatrix}$ (rotation de $90^\\circ$, $P_A(T) = T^2 + 1$)',
              it: '$A = \\begin{pmatrix} 0 & -1 \\\\ 1 & 0 \\end{pmatrix}$ (rotazione di $90^\\circ$, $P_A(T) = T^2 + 1$)'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $T^2 + 1$ hat keine reellen Nullstellen, nur die komplexen Eigenwerte $\\pm i$.',
              en: 'Correct! $T^2 + 1$ has no real roots, only the complex eigenvalues $\\pm i$.',
              fr: 'Exact ! $T^2 + 1$ n\'a aucune racine réelle, seulement les valeurs propres complexes $\\pm i$.',
              it: 'Esatto! $T^2 + 1$ non ha radici reali, ma solo gli autovalori complessi $\\pm i$.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$A = \\begin{pmatrix} 0 & 1 \\\\ 1 & 0 \\end{pmatrix}$',
              en: '$A = \\begin{pmatrix} 0 & 1 \\\\ 1 & 0 \\end{pmatrix}$',
              fr: '$A = \\begin{pmatrix} 0 & 1 \\\\ 1 & 0 \\end{pmatrix}$',
              it: '$A = \\begin{pmatrix} 0 & 1 \\\\ 1 & 0 \\end{pmatrix}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Das ist eine Spiegelung mit $P_A(T) = T^2 - 1$ und reellen Eigenwerten $\\pm 1$.',
              en: 'This is a reflection with $P_A(T) = T^2 - 1$ and real eigenvalues $\\pm 1$.',
              fr: 'C\'est une réflexion avec $P_A(T) = T^2 - 1$ et des valeurs propres réelles $\\pm 1$.',
              it: 'È una riflessione con $P_A(T) = T^2 - 1$ e autovalori reali $\\pm 1$.'
            }
          }
        ]
      },
      {
        id: 'distinct_ev',
        hypothesisLabel: {
          de: 'Trigonalisierbar $\\not\\Rightarrow$ Diagonalisierbar',
          en: 'Triangularizable $\\not\\Rightarrow$ Diagonalizable',
          fr: 'Trigonalisable $\\not\\Rightarrow$ Diagonalisable',
          it: 'Triangolarizzabile $\\not\\Rightarrow$ Diagonalizzabile'
        },
        prompt: {
          de: 'Welche Matrix über $\\mathbb{C}$ ist bereits obere Dreiecksmatrix (also trigonalisierbar), aber NICHT diagonalisierbar?',
          en: 'Which matrix over $\\mathbb{C}$ is already upper triangular (hence triangularizable), yet NOT diagonalizable?',
          fr: 'Quelle matrice sur $\\mathbb{C}$ est déjà triangulaire supérieure (donc trigonalisable), mais NON diagonalisable ?',
          it: 'Quale matrice su $\\mathbb{C}$ è già triangolare superiore (quindi triangolarizzabile), ma NON diagonalizzabile?'
        },
        options: [
          {
            id: 'a',
            text: {
              de: '$A = \\begin{pmatrix} 2 & 1 \\\\ 0 & 2 \\end{pmatrix}$',
              en: '$A = \\begin{pmatrix} 2 & 1 \\\\ 0 & 2 \\end{pmatrix}$',
              fr: '$A = \\begin{pmatrix} 2 & 1 \\\\ 0 & 2 \\end{pmatrix}$',
              it: '$A = \\begin{pmatrix} 2 & 1 \\\\ 0 & 2 \\end{pmatrix}$'
            },
            isCorrect: true,
            explanation: {
              de: 'Richtig! $\\lambda = 2$ hat algebraische Vielfachheit $2$, aber $\\dim \\ker(A - 2 E_2) = 1 < 2$.',
              en: 'Correct! $\\lambda = 2$ has algebraic multiplicity $2$, yet $\\dim \\ker(A - 2 E_2) = 1 < 2$.',
              fr: 'Exact ! $\\lambda = 2$ a une multiplicité algébrique de $2$, mais $\\dim \\ker(A - 2 E_2) = 1 < 2$.',
              it: 'Esatto! $\\lambda = 2$ ha molteplicità algebrica $2$, ma $\\dim \\ker(A - 2 E_2) = 1 < 2$.'
            }
          },
          {
            id: 'b',
            text: {
              de: '$A = \\begin{pmatrix} 2 & 1 \\\\ 0 & 3 \\end{pmatrix}$',
              en: '$A = \\begin{pmatrix} 2 & 1 \\\\ 0 & 3 \\end{pmatrix}$',
              fr: '$A = \\begin{pmatrix} 2 & 1 \\\\ 0 & 3 \\end{pmatrix}$',
              it: '$A = \\begin{pmatrix} 2 & 1 \\\\ 0 & 3 \\end{pmatrix}$'
            },
            isCorrect: false,
            explanation: {
              de: 'Zwei verschiedene Eigenwerte $2 \\ne 3$ erzwingen sofort Diagonalisierbarkeit!',
              en: 'Two distinct eigenvalues $2 \\ne 3$ immediately force diagonalizability!',
              fr: 'Deux valeurs propres distinctes $2 \\ne 3$ entraînent immédiatement la diagonalisabilité !',
              it: 'Due autovalori distinti $2 \\ne 3$ implicano immediatamente la diagonalizzabilità!'
            }
          }
        ]
      }
    ]
  }
];
