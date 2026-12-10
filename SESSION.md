# SESSION — sesiune de iarnă, Facultatea de Inginerie ULBS (Calculatoare / TI)

Exemplu de set de date. Valorile sunt ilustrative și se înlocuiesc cu datele reale din interviu.

## Schema (TypeScript)
```ts
type Slot = { id: string; day: string; start: string; end: string }
type Room = { id: string; capacity: number; equipment: string[]; building: string; unavailable: string[] }
type Course = { id: string; name: string; year: 1|2|3|4; semester: 1|2; instructorId: string; durationMin: number; students: number; needsLab: string | null; hard: boolean; department: string }
type Enrollment = { studentId: string; courseId: string; retake: boolean }
type Instructor = { id: string; name: string; unavailable: string[] }
```
Tables in PostgreSQL mirror these types; `unavailable` holds slot ids.

## Zile și intervale
Zile: 2027-01-18 … 2027-01-29 (luni–vineri, 10 zile).
Intervale: S1 08:00–10:00 · S2 10:00–12:00 · S3 12:00–14:00 · S4 14:00–16:00 · S5 16:00–18:00.

## Săli
| Sală | Capacitate | Echipament | Clădire | Indisponibilă |
|------|-----------|------------|---------|---------------|
| C101 | 120 | proiector | Corp C | 2027-01-22 S1–S2 |
| C102 | 60 | proiector | Corp C | |
| L201 | 30 | pc | Corp L | |
| L202 | 30 | pc | Corp L | 2027-01-27 |
| L301 | 24 | electronica | Corp L | |

## Cursuri
| Id | Curs | An | Sem | Profesor | Durată | Studenți | Lab | Greu |
|----|------|----|-----|----------|--------|----------|-----|------|
| ALG | Algoritmi și structuri de date | 2 | 1 | P1 | 120 | 95 | – | da |
| POO | Programare orientată pe obiecte | 2 | 1 | P2 | 120 | 90 | pc | nu |
| BD | Baze de date | 3 | 1 | P3 | 120 | 80 | pc | nu |
| SO | Sisteme de operare | 3 | 1 | P4 | 120 | 78 | – | da |
| RC | Rețele de calculatoare | 3 | 1 | P5 | 120 | 75 | – | nu |
| CE | Circuite electronice | 2 | 1 | P6 | 120 | 22 | electronica | da |
| MAT | Matematici speciale | 1 | 1 | P7 | 120 | 110 | – | da |
| PCLP | Programarea calculatoarelor | 1 | 1 | P8 | 120 | 108 | pc | nu |

## Înscrieri (extras, inclusiv restanțieri între ani)
| Student | An | Cursuri curente | Restanțe |
|---------|----|-----------------|----------|
| S001 | 2 | ALG, POO, CE | MAT |
| S002 | 3 | BD, SO, RC | ALG |
| S003 | 3 | BD, SO, RC | POO, PCLP |
| S004 | 2 | ALG, POO | PCLP |
| S005 | 3 | BD, SO, RC | CE |
Restanțele creează coliziuni între ani (ex. S002: ALG anul 2 vs. cursuri anul 3).

## Baseline: orarul manual publicat
- 3 studenți cu două examene în aceeași zi (de identificat în datele reale).
- Pauză între examenele grupei < 2 zile pentru mai multe grupe.
- Criteriu de comparație: violări hard = 0, penalizare soft totală, timp de generare, număr de modificări după publicare.
