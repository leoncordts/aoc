# Baut den kompletten Tab "JSON Ref" neu: Bauchbinden, Apex-Momente, Legendary statt Apex.
import csv, json, sys, urllib.request, io

B = sys.argv[1]
URL = sys.argv[2]
cards = json.load(open(sys.argv[3], encoding='utf-8'))['characters']
final = json.load(open(f'{B}/final.json', encoding='utf-8'))

rows = list(csv.reader(io.StringIO(urllib.request.urlopen(URL).read().decode('utf-8'))))
head = rows[0]
for col in ['Bild', 'Moment']:
    if col not in head:
        head.append(col)
idx = {h: i for i, h in enumerate(head)}
body = [r + [''] * (len(head) - len(r)) for r in rows[1:]]

# 1) Bauchbinden: nur Titel ersetzen, die nicht sagen, wer die Person ist
TITLES = {
    'Alfred Nobel': 'Erfinder des Dynamits',
    'Joe Biden': '46. US-Präsident',
    'Kaiser Wilhelm II.': 'Deutscher Kaiser · 1914',
    'Pope Francis II.': 'Oberhaupt der katholischen Kirche',
    'Vladimir Iljic Lenin': 'Gründer der Sowjetunion · 1917',
    'Michail Gorbatschow': 'Letzter Sowjetführer · 1991',
    'Erich Honecker': 'DDR-Staatschef · 1987',
    'Karl Marx': 'Philosoph & Ökonom · 1848',
    'George Washington': '1. US-Präsident · 1789',
    'Benito Mussolini': 'Faschistischer Diktator · 1935',
    'Tutankhamun': 'Pharao von Ägypten · 1324 v. Chr.',
    'Abraham Lincoln': '16. US-Präsident · 1863',
    'Winston Churchill': 'Britischer Kriegspremier · 1940',
    'Barack Obama': '44. US-Präsident',
    'Konrad Adenauer': 'Erster Bundeskanzler · 1951',
    'Katharina II.': 'Zarin von Russland · 1785',
    'Otto von Bismarck': 'Reichskanzler · 1878',
    'Nikolaus Romanow II.': 'Letzter Zar · 1917',
    'Christopher Columbus': 'Seefahrer · 1492',
    'Martin Luther King': 'Bürgerrechtler',
    'Napoleon Bonaparte': 'Kaiser der Franzosen · 1807',
    'Dschingis Khan': 'Gründer des Mongolenreichs · 1206',
    'Jeffrey Epstein': 'Financier & Sexualstraftäter',
    'Kleopatra': 'Pharaonin · 34 v. Chr.',
    'Mao Zedong': 'Vorsitzender der KP Chinas · 1958',
    'Adolf Hitler': 'Diktator des Dritten Reichs · 1939',
    'J. Robert Oppenheimer': 'Vater der Atombombe',
    'Donald Trump': '45. & 47. US-Präsident',
    'Kim Jong Un': 'Diktator Nordkoreas',
    'Bruno Kahl': 'BND-Präsident',
    'Kyrylo Budanov': 'Chef Militärgeheimdienst Ukraine',
    'Chen Wenqing': 'Geheimdienstchef China',
    'Richard Moore': 'MI6-Chef',
    'Alexander Bortnikov': 'FSB-Direktor',
    'Kanye West': 'Rapper & Produzent',
    'MrBeast': 'YouTuber',
    'Mansa Musa I.': 'König von Mali · 1324',
}

# 2) Bisherige Apex-Karten werden Legendary ohne Aura
OLD_APEX = {'J. Robert Oppenheimer', 'Angela Merkel', 'Edward Snowden', 'Steve Jobs', 'Sam Altman',
            'Donald Trump', 'Julian Assange', 'Satoshi Nakamoto', 'Vladimir Putin', 'Xi Jinping'}

KEYS = ['tech', 'capital', 'influence', 'intrigue', 'sabotage', 'force']
GAME_COLS = ['Spiel Tech', 'Spiel Kapital', 'Spiel Einfluss', 'Spiel Intrige', 'Spiel Sabotage', 'Spiel Gewalt']
FINAL = {r['name']: r for r in final}
refilled = []
changed_titles = 0
for r in body:
    name, typ = r[idx['Name']], r[idx['Type']]
    if typ == 'effect':
        continue
    if name in TITLES:
        r[idx['Title']] = TITLES[name]; changed_titles += 1
    # Typ aus dem Sheet respektieren; Aura gibt es nur noch für Apex/Anomaly
    if r[idx['Type']] not in ('apex', 'anomaly') and r[idx['PassiveStat']]:
        r[idx['PassiveStat']] = ''; r[idx['PassiveVal']] = ''
    # Spielwerte und Begründung nach Namen zuordnen, da Sheet-Zellen verrutscht sein können.
    if name in FINAL:
        f = FINAL[name]
        for k, c in zip(KEYS, GAME_COLS):
            r[idx[c]] = str(f['stats'][k])
        r[idx['Begründung']] = f['why']
        refilled.append(name)

# 3) Apex-Momente als eigene Karten (FIFA-Prinzip): Basiswerte + 6 auf der Moment-Achse
KEYS = ['tech', 'capital', 'influence', 'intrigue', 'sabotage', 'force']
GAME_COLS = ['Spiel Tech', 'Spiel Kapital', 'Spiel Einfluss', 'Spiel Intrige', 'Spiel Sabotage', 'Spiel Gewalt']
MOMENTS = [
    # id, Basis, Name, Bauchbinde, Moment, Achse, Bild, Bio, BackText
    (301, 'Sam Altman', 'Sam Altman ’22', 'OpenAI-CEO', 'ChatGPT-Launch ’22', 'tech', 'altman',
     'Der Tag, an dem die KI erwachte.',
     'Am 30. November 2022 stellt OpenAI ChatGPT ins Netz. Fünf Tage später hat es eine Million Nutzer, zwei Monate später hundert Millionen. Sam Altman wird über Nacht zum Gesicht einer neuen Ära.'),
    (302, 'J. Robert Oppenheimer', 'Oppenheimer ’45', 'Vater der Atombombe', 'Trinity-Test ’45', 'force', 'oppenheimer',
     'Jetzt bin ich der Tod geworden.',
     '16. Juli 1945, Wüste von New Mexico: Die erste Atombombe der Welt explodiert. Oppenheimer zitiert die Bhagavad Gita, und die Menschheit besitzt von nun an eine Waffe, die sie selbst auslöschen kann.'),
    (303, 'Satoshi Nakamoto', 'Satoshi Nakamoto ’09', 'Bitcoin-Erfinder', 'Genesis-Block ’09', 'capital', 'nakamoto',
     'Block 0. Die Bank wird überflüssig.',
     '3. Januar 2009: Ein Unbekannter erzeugt den ersten Bitcoin-Block und versteckt darin eine Schlagzeile über Bankenrettungen. Wer Satoshi ist, weiß bis heute niemand. Sein Vermögen rührt er nie an.'),
    (304, 'Steve Jobs', 'Steve Jobs ’07', 'Apple-Gründer', 'iPhone-Keynote ’07', 'influence', 'jobs',
     'Ein iPod, ein Telefon, ein Internet-Kommunikator.',
     '9. Januar 2007, Macworld: Steve Jobs zieht das iPhone aus der Tasche. Drei Geräte in einem, bedient mit dem Finger. Diese Präsentation verändert, wie Milliarden Menschen leben.'),
    (305, 'Martin Luther King', 'Martin Luther King ’63', 'Bürgerrechtler', 'I Have a Dream ’63', 'influence', 'king',
     'I have a dream.',
     '28. August 1963, Lincoln Memorial: Vor 250.000 Menschen spricht Martin Luther King von seinem Traum einer gleichberechtigten Nation. Ein Jahr später wird der Civil Rights Act Gesetz.'),
    (306, 'Edward Snowden', 'Edward Snowden ’13', 'NSA-Whistleblower', 'NSA-Leak ’13', 'intrigue', 'snowden',
     'Ich will nicht in einer Welt leben, in der alles aufgezeichnet wird.',
     'Juni 2013, Hongkong: Ein 29-jähriger NSA-Mitarbeiter übergibt Journalisten Zehntausende geheime Dokumente. Die Welt erfährt, dass ihre Kommunikation massenhaft überwacht wird.'),
    (307, 'Julian Assange', 'Julian Assange ’10', 'WikiLeaks-Gründer', 'Cablegate ’10', 'sabotage', 'assange',
     'Wenn Kriege mit Lügen beginnen, können sie mit der Wahrheit enden.',
     'November 2010: WikiLeaks veröffentlicht 250.000 Depeschen der US-Diplomatie. Regierungen weltweit stehen bloßgestellt da, und Assange wird zum meistgesuchten Verleger der Welt.'),
    (308, 'George Soros', 'George Soros ’92', 'Spekulant', 'Schwarzer Mittwoch ’92', 'sabotage', 'soros',
     'Der Mann, der die Bank of England sprengte.',
     '16. September 1992: Soros wettet zehn Milliarden Dollar gegen das britische Pfund. Am Abend muss Großbritannien das Europäische Währungssystem verlassen. Soros verdient an einem einzigen Tag eine Milliarde.'),
]

# GTI-Formel wie bei Kartenwerte V4 (gleiche Skala)
def power(stats):
    v = sorted(stats.values(), reverse=True)
    return 0.6 * (sum(v[:3]) / 3) + 0.4 * (sum(v) / 6)
powers = [r['power'] for r in final]
pmin, pmax = min(powers), max(powers)
def gti_of(stats):
    return min(100, round(70 + 29 * (power(stats) - pmin) / (pmax - pmin)))

by_name = {r[idx['Name']]: r for r in body}
moment_rows = []
for mid, base, name, title, moment, axis, img, bio, back in MOMENTS:
    src = by_name[base]
    stats = {k: int(src[idx[c]]) for k, c in zip(KEYS, GAME_COLS)}
    stats[axis] = min(92, stats[axis] + 6)
    r = list(src)
    r[idx['ID']] = str(mid); r[idx['Name']] = name; r[idx['Title']] = title; r[idx['Type']] = 'apex'
    r[idx['Bio']] = bio; r[idx['BackText']] = back; r[idx['GTI']] = str(gti_of(stats))
    # Der Import erwartet in PassiveStat die bisherigen Sheet-Bezeichnungen.
    passive_axis = {'tech': 'tech', 'capital': 'finance', 'influence': 'manipulation',
                    'intrigue': 'kingmaking', 'sabotage': 'erosion', 'force': 'arsenal'}[axis]
    r[idx['PassiveStat']] = passive_axis; r[idx['PassiveVal']] = '20'; r[idx['Syn']] = ''; r[idx['Cost']] = ''
    for k, c in zip(KEYS, GAME_COLS):
        r[idx[c]] = str(stats[k])
    r[idx['Begründung']] = f'Moment-Karte: {moment} – {base} auf dem Höhepunkt, +6 {dict(zip(KEYS, ["Tech","Kapital","Einfluss","Intrige","Sabotage","Gewalt"]))[axis]}'
    r[idx['Bild']] = img; r[idx['Moment']] = moment
    moment_rows.append(r)

# Moment-Karten direkt hinter die letzte Charakterzeile
last_char = max(i for i, r in enumerate(body) if r[idx['Type']] != 'effect' and r[idx['Name']])
body = body[:last_char + 1] + moment_rows + body[last_char + 1:]

with open(f'{B}/JSON_Ref_Apex_Momente.csv', 'w', newline='', encoding='utf-8') as fh:
    csv.writer(fh).writerows([head] + body)
print('Spielwerte wieder aufgefüllt:', refilled)
print('Titel ersetzt:', changed_titles, '| Moment-Karten:', len(moment_rows), '| Zeilen:', len(body))
for r in moment_rows:
    print(' ', r[idx['Name']], '| GTI', r[idx['GTI']], '|', ' '.join(r[idx[c]] for c in GAME_COLS), '|', r[idx['Moment']])
