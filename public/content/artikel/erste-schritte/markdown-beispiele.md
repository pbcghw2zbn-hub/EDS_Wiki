Diese Seite zeigt alle Formatierungen, die im Wiki funktionieren. Öffne die Datei `markdown-beispiele.md`, um zu sehen, wie sie geschrieben werden.

## Text

Normaler Text mit **fett**, *kursiv*, ~~durchgestrichen~~ und `Code im Text`. Tastenkürzel: <kbd>Strg</kbd> + <kbd>C</kbd>.

Ein [interner Link](../schulalltag/stundenzeiten.md), ein [Sprung zu einem Abschnitt](#tabellen) und ein [externer Link](https://www.markdownguide.org/basic-syntax/).

## Listen

- Aufzählung
- Noch ein Punkt
  - Eingerückter Unterpunkt

1. Nummerierte Liste
2. Zweiter Schritt

- [x] Erledigt
- [ ] Noch offen

## Tabellen

| Spalte A | Spalte B | Rechtsbündig |
|---|:---:|---:|
| Links | Zentriert | 12 |
| Beispiel | Wert | 3,5 |

## Bilder

Bilder liegen in `public/content/bilder/`. Der Text in Anführungszeichen wird zur Bildunterschrift:

![Beispielgrafik eines Wiki-Artikels](../../bilder/beispielbild.svg "Eine Beispielgrafik mit Bildunterschrift")

## Hinweisboxen

> [!HINWEIS]
> Für neutrale Zusatzinformationen.

> [!TIPP]
> Für hilfreiche Abkürzungen und Empfehlungen.

> [!WARNUNG]
> Wenn man etwas beachten muss.

> [!WICHTIG] Eigener Titel
> Hinter dem Typ kann ein eigener Titel stehen.

> Ein normales Zitat ohne Typ bleibt ein Zitat.

## Codeblöcke

Codeblöcke haben automatisch einen „Kopieren“-Knopf:

```javascript
function begruessung(name) {
  return `Hallo ${name}!`;
}
```

```text
Server: drucker.musterschule.example
```

## Trennlinie

---

### Kleinere Überschrift

Überschriften mit `##` und `###` erscheinen im Inhaltsverzeichnis.
