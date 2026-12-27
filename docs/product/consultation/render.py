"""Render the three static, synthetic SleepReport consultation studies."""
from pathlib import Path
import math
from fonts import encode_text, string_width
from tagged import A4, TaggedCanvas
from scenario import NIGHTS, TIRED

root = Path(__file__).resolve().parent
W, H = A4
left, right = 38, W - 38
navy, muted, line = '#172441', '#46536B', '#CCD3DF'
indigo, lilac = '#48489B', '#EFEEFA'
teal, mint = '#106961', '#E6F3EF'
rust, sand = '#98432B', '#F9EEE6'
white = '#FFFFFF'

def rgb(color):
    return ' '.join(f'{channel / 255:.6f}' for channel in bytes.fromhex(color[1:]))

def points(*values):
    return ' '.join(f'{value:.7g}' for value in values)

def txt(x, y, value, size=10, color=navy, font='V', align='left', limit=None, role='P'):
    width = string_width(value, font, size)
    if limit is not None and width > limit:
        raise ValueError((value, width, limit))
    start = x - {'left': 0, 'right': width, 'center': width / 2}[align]
    assert 0 < start and start + width < W and 0 < y < H, (value, x, y)
    # Readers that ignore ActualText concatenate runs inside a single tag.
    # Append the separator after alignment so the visible glyphs stay put.
    if c.marked:
        value += ' '
    with c.drawing(role):
        # Hex strings keep arbitrary glyph bytes separate from PDF operators.
        glyphs = encode_text(value, font).hex()
        c.emit(f'{rgb(color)} rg BT 1 0 0 1 {points(start, H - y)} Tm /{font} {size} Tf <{glyphs}> Tj ET')

def rule(x, y, end, bottom=None, color=line, pen=.6):
    with c.drawing('Artifact'):
        stop = H - (y if bottom is None else bottom)
        c.emit(f'{rgb(color)} RG {pen} w {points(x, H - y)} m {points(end, stop)} l S')

def rect(x, y, width, height, fill, r=0):
    # Work in PDF coordinates, with the origin at the bottom left.
    bottom, top, end = H - y - height, H - y, x + width
    with c.drawing('Artifact'):
        c.emit(f'{rgb(fill)} rg')
        # Keep the same cubic path even for square corners. A rectangle
        # operator changes edge antialiasing on the striped tables.
        d = r * .4472
        c.emit(f'{points(x + r, bottom)} m {points(end - r, bottom)} l')
        c.emit(f'{points(end - d, bottom, end, bottom + d, end, bottom + r)} c')
        c.emit(f'{points(end, top - r)} l')
        c.emit(f'{points(end, top - d, end - d, top, end - r, top)} c')
        c.emit(f'{points(x + r, top)} l')
        c.emit(f'{points(x + d, top, x, top - d, x, top - r)} c')
        c.emit(f'{points(x, bottom + r)} l')
        c.emit(f'{points(x, bottom + d, x + d, bottom, x + r, bottom)} c h f*')

def dot(x, y, r, color):
    y = H - y
    d = r * 4 * (math.sqrt(2) - 1) / 3
    with c.drawing('Artifact'):
        c.emit(f'{rgb(color)} rg {points(x + r, y)} m')
        c.emit(f'{points(x + r, y + d, x + d, y + r, x, y + r)} c')
        c.emit(f'{points(x - d, y + r, x - r, y + d, x - r, y)} c')
        c.emit(f'{points(x - r, y - d, x - d, y - r, x, y - r)} c')
        c.emit(f'{points(x + d, y - r, x + r, y - d, x + r, y)} c f*')

def label(x, y, s, color=muted):
    txt(x, y, s, 9, color, 'B', role='H2')

def page(file, title, caption, ink):
    start(file, title + ' | SleepReport • Données simulées')
    c.section()
    dot(49, 39, 11, ink)
    dot(54, 35, 9, white)
    dot(56, 38, 2, ink)
    txt(68, 44, 'SleepReport', 14, navy, 'B')
    txt(right, 43, 'DÉMONSTRATION   /   DONNÉES SIMULÉES', 9, ink, 'B', 'right')
    rule(left, 63, right, color=ink, pen=1.2)
    txt(left, 101, title, 26, navy, 'B', role='H1')
    txt(left, 124, '1–14 juin 2026   /   Paris   /   ' + caption, 10.4, muted, limit=520)

def footer(mark, ink):
    rule(left, 766, right)
    txt(left, 785, 'Scénario fictif  ·  12 nuits complètes sur 14  ·  Les 4 et 11 juin sont sans mesure.', 9, muted)
    txt(left, 803, 'Support de discussion en consultation. Aucune conclusion diagnostique.', 9, muted)
    txt(right, 803, mark + '   /   1 sur 1', 9, ink, 'B', 'right')

def nightly_values(minutes):
    values = [f"{i} juin, {hour(value) if value is not None else 'sans mesure'}."
              for i, value in enumerate(minutes, 1)]
    return "Sommeil par date de réveil en juin 2026. " + " ".join(values)

def hour(minutes):
    return f'{minutes//60} h {minutes%60:02}'

def clock(minutes):
    return f'{(22 + minutes//60)%24:02} h {minutes%60:02}'

def mean(group, field):
    return math.floor(sum(t[field] for t in group if t)/sum(t is not None for t in group) + .5)

def start(file, title):
    global c
    c = TaggedCanvas(root / file, title)

def finish(mark, ink):
    footer(mark, ink)
    c.end_page()
    c.save()

def check():
    assert len(NIGHTS) == 14 and [i+1 for i,t in enumerate(NIGHTS) if t is None] == [4,11]
    assert len(TIRED)==10 and sum(TIRED.values())==6
    assert [mean(NIGHTS,i) for i in range(3)] == [103,416,27]
    assert [mean(NIGHTS[:7],i) for i in range(3)] == [94,430,21]
    assert [mean(NIGHTS[7:],i) for i in range(3)] == [112,402,32]
    assert all(0 <= start < start+asleep+awake < 720 for start,asleep,awake in filter(None,NIGHTS))

def brief():
    page('A-synthese.pdf', 'Synthèse du sommeil', '14 jours avant la consultation', indigo)
    rect(left, 147, right-left, 107, lilac, 11)
    label(55, 171, 'SOMMEIL MOYEN PAR NUIT', indigo)
    txt(53, 208, hour(mean(NIGHTS,1)), 35, navy, 'B')
    txt(55, 238, '12 nuits avec mesure complète', 9.5, muted)
    rule(279, 163, 279, 238, '#C0C0D9')
    txt(302, 174, '28 min de moins par nuit', 14, indigo,'B')
    txt(302, 196, 'la deuxième semaine', 14, indigo,'B')
    txt(302, 220, '7 h 10 puis 6 h 42, sur 6 nuits', 10)
    txt(302, 235, 'complètes chaque semaine.', 10)
    for x, name, value in [(38,'Endormissement moyen','23 h 43'),(240,'Réveil moyen','07 h 06'),(399,'Éveil nocturne moyen','27 min')]:
        txt(x, 286, name, 10, muted)
        txt(x, 312, value, 18, navy, 'B')
    rule(left, 333, right)
    txt(left, 362, 'Durée enregistrée par nuit', 14, navy, 'B', role='H2')
    txt(right, 362, 'Jour du réveil', 9.5, muted, 'V', 'right')
    with c.figure(nightly_values(t[1] if t else None for t in NIGHTS)):
        for hours in [0,4,8]:
            y = 494 - hours * 13.5
            rule(73, y, right, color=line)
            txt(63, y+3, f'{hours} h', 9, muted, 'V', 'right')
        for i, t in enumerate(NIGHTS):
            x = 89 + i*34.7
            if t:
                height = t[1]*13.5/60
                rect(x-10,494-height,20,height,indigo if i<7 else teal,2)
            else:
                txt(x, 464, 'n.d.', 8.5, muted, 'B', 'center')
            txt(x, 511, str(i+1), 9, muted, 'V', 'center')
        for x, name, color in [(191,'1–7 juin',indigo), (433,'8–14 juin',teal)]:
            txt(x, 531, name, 9.4, color, 'B','center')
        rule(314, 387, 314, 531)
    txt(left, 556, 'n.d. = sans donnée. Moyennes calculées avant arrondi à la minute.', 9, muted)
    rule(left, 574, right)
    label(left, 596, 'JOURNAL PERSONNEL', teal)
    txt(left, 617, 'Fatigue au réveil signalée 6 fois sur 10 réponses. Quatre matins sans réponse.', 10.3, navy, limit=519)
    rect(left, 642, right-left, 102, '#F1F4F7', 8)
    label(54, 665, 'TEXTE À REPRENDRE DANS LE DOSSIER', indigo)
    lines = [
        'Données simulées du 1er au 14 juin 2026. 12 nuits sur 14 sont complètes.',
        'Sommeil moyen de 6 h 56 par nuit, avec 27 min d’éveil cumulé. La moyenne',
        'passe de 7 h 10 à 6 h 42. Fatigue au réveil signalée 6 matins sur 10 renseignés.',
        'Aucune conclusion diagnostique.',
    ]
    with c.paragraph(lines):
        for i, line_text in enumerate(lines):
            txt(54, 685 + i * 15, line_text, 10.6, navy, limit=488)
    finish('A', indigo)

def diary():
    page('B-agenda.pdf', 'Agenda des nuits', 'Une ligne par date de réveil', teal)
    txt(left,158,'De l’endormissement au réveil',14,navy,'B', role='H2')
    txt(left,179,'La barre inclut les éveils. La colonne « Sommeil » les exclut.',10,muted)
    x0 = 112
    scale = 216 / 720
    with c.group("Table"):
        with c.row() as cell:
            with cell():
                label(left, 210, 'JUIN')
            with cell("Endormissement et réveil final"):
                for hr in range(0,13,3):
                    txt(x0+hr*18, 210, f'{(22+hr)%24:02} h', 8.6, muted, 'V', 'center')
            for x,s in [(395,'Sommeil'),(462,'Éveil'),(556,'Fatigue¹')]:
                with cell():
                    txt(x,210,s,9,muted,'B','right')
        days = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.']
        for i, t in enumerate(NIGHTS):
            y = 235 + 27*i + (7 if i>=7 else 0)
            if i%7 >= 5:
                rect(left-4,y-15,right-left+8,26,mint)
            rule(left,y-15,right)
            with c.row() as cell:
                with cell(f"{days[i%7]} {i+1} juin"):
                    txt(38,y+2,days[i%7],9.5,navy)
                    txt(91,y+2,str(i+1),10,navy,'B','right')
                for hr in range(0,13,3):
                    rule(x0+hr*18,y-14,x0+hr*18,y+11,line,.4)
                if t:
                    start_min, asleep, awake = t
                    end_min = sum(t)
                    p, q = x0+start_min*scale,x0+end_min*scale
                    rect(p,y-10,q-p,16,teal,3)
                    with cell(f"De {clock(start_min)} à {clock(end_min)}"):
                        txt(p+5,y+1,clock(start_min),8.7,white,'B')
                        txt(q-5,y+1,clock(end_min),8.7,white,'B','right')
                    with cell():
                        txt(395,y+2,hour(asleep),10.2,navy,'B','right')
                    with cell():
                        txt(462,y+2,f'{awake} min',9.5,navy,'V','right')
                else:
                    rect(x0+44,y-12,128,20,white)
                    with cell():
                        txt(x0+108,y+2,'Sans mesure',9.3,muted,'V','center')
                    for x in (395, 462):
                        with cell("Sans mesure"):
                            txt(x,y+2,'–',10,muted,'V','right')
                with cell("Sans réponse" if i+1 not in TIRED else None):
                    txt(556,y+2,{True:'Oui',False:'Non',None:'–'}[TIRED.get(i+1)],10,navy,'V','right')
    rule(left,606,right,color=teal,pen=1.1)
    txt(left,627,'Moyenne des 12 nuits complètes',10.2,teal,'B')
    txt(395,627,'6 h 56',11,teal,'B','right')
    txt(462,627,'27 min',10,teal,'B','right')
    txt(left,657,'¹ Fatigue au réveil déclarée dans le journal. Le tiret indique une valeur absente.',9.7,muted,limit=520)
    rect(left,681,right-left,63,mint,8)
    label(53,703,'À RETENIR',teal)
    txt(53,725,'Sommeil moyen de 7 h 10 puis 6 h 42. Fatigue signalée 6 matins sur 10 renseignés.',9.7,navy,limit=490)
    finish('B', teal)

def trends():
    page('C-comparaison.pdf', 'Deux semaines en regard', '6 nuits complètes par semaine', rust)
    txt(left,167,'Le réveil moyen reste proche de 7 h.',19,navy,'B', role='H2')
    txt(left,192,'La deuxième semaine, l’endormissement est plus tardif et le temps d’éveil cumulé par nuit augmente.',10,muted,limit=520)
    for x, name, value, fill, ink in [(38,'01–07 JUIN','7 h 10',lilac,indigo),(306,'08–14 JUIN','6 h 42',sand,rust)]:
        rect(x,217,251,105,fill,9)
        label(x+16,241,name,ink)
        txt(x+15,278,value,30,ink,'B')
        txt(x+16,306,'Sommeil moyen par nuit',10,navy)
    txt(left,356,'Comparaison par jour de réveil',13.5,navy,'B', role='H2')
    txt(right,356,'Sommeil enregistré',9.4,muted,'V','right')
    with c.figure(nightly_values(t[1] if t else None for t in NIGHTS)):
        for i,day in enumerate(['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.']):
            x = 70+i*76
            txt(x,386,day,10,navy,'B','center')
            for j,color in [(0,indigo),(1,rust)]:
                v=NIGHTS[i+7*j]
                if v:
                    h=v[1]/5
                    rect(x-18+20*j,494-h,16,h,color,2)
                txt(x,514+18*j,hour(v[1]) if v else '–',10,color,'B' if j else 'V','center')
            if not NIGHTS[i]:
                txt(x,453,'Sans',9,muted,'V','center')
                txt(x,466,'mesure',9,muted,'V','center')
        rule(left,494,right)
    txt(left,555,'1–7 juin en premier, 8–14 juin en second. Barres depuis zéro, même échelle.',9,muted)
    rule(left,573,right)
    with c.group("Table"):
        with c.row() as cell:
            for x,k in [(38,'MOYENNE'),(318,'1–7 JUIN'),(433,'8–14 JUIN'),(555,'ÉCART')]:
                with cell():
                    txt(x,593,k,8.9,muted,'B','left' if x==38 else 'right')
        for j,row in enumerate([('Endormissement','23 h 34','23 h 52','+18 min'),
                                 ('Réveil','07 h 05','07 h 06','+1 min'),
                                 ('Éveil cumulé par nuit','21 min','32 min','+11 min'),
                                 ('Sommeil','7 h 10','6 h 42','−28 min')]):
            y=617+23*j
            with c.row() as cell:
                for x,s in zip([38,318,433,555],row):
                    with cell():
                        txt(x,y,s,10.5,navy,'B' if x==555 or j==3 else 'V','left' if x==38 else 'right')
    rule(left,699,right)
    label(left,720,'RESSENTI AU RÉVEIL',rust)
    txt(left,740,'Fatigue signalée 2 fois sur 5 réponses la première semaine, puis 4 fois sur 5.',10.3,navy,limit=519)
    finish('C', rust)

if __name__ == '__main__':
    check()
    brief()
    diary()
    trends()
