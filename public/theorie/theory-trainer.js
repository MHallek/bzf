/* Shared UI for the Angular view and the offline HTML entry point. */
/* BZF UI: quick feedback and toast */
/* BZF UI: navigation and catalog pages */
(() => {
  'use strict';
  const C = globalThis.BzfTheoryCore;
  const bank = globalThis.BzfTheoryCatalog;
  const byId = new Map(bank.map((q) => [q.id, q]));
  // Redaktionelle Lerntexte zur Katalogfassung 2024; keine amtlichen Verfahrenstexte.
  const studyNotes2024 = {
    1: ["Die ITU koordiniert weltweit, welche Frequenzbereiche den Funkdiensten zur Verfügung stehen. Die IATA ist dagegen ein Verband von Fluggesellschaften.", "ITU: Frequenzen über Ländergrenzen hinweg"],
    2: ["Die Katalogfrage zielt auf das Telekommunikationsgesetz (TKG), weil es um den Betrieb einer Funkanlage und die Frequenznutzung geht, nicht um die Zulassung des Luftfahrzeugs.", "Funkanlage → TKG, Flugfunkzeugnis → FlugfunkV."],
    3: ["In der Katalogfrage ist die Bundesnetzagentur die Zuteilungsbehörde. Die Flugsicherung nutzt Funkkanäle für ihre Dienste; sie ist nicht die hier gefragte Behörde.", "Zuteilen ≠ funken"],
    4: ["In der Katalogfrage braucht der Luftsportgeräteführer im Luftraum D ein Flugfunkzeugnis: Dort greift die Ausnahme für Luftsportgeräte nicht. Für Funk an Bord eines Ausbildungsluftfahrzeugs gilt eine eigene Ausnahme.", "Der Unterschied ist „im Luftraum D“, nicht „in der Platzrunde“."],
    5: ["Die Katalogfrage meint mit RÜCKHOLER die Funkstelle im Rückholfahrzeug. Nicht das Rufzeichen an sich befreit von der Zeugnispflicht, sondern der ausschließliche Funkkontakt mit Freiballonen, Luftsportgeräten oder Segelflugzeugen.", "Das entscheidende Wort ist „ausschließlich“, nicht das Rufzeichen."],
    6: ["In der Katalogfrage zählt, dass das Luftfahrzeug zur Ausbildung eingesetzt wird. Ob der Schüler seine Platzrunde an einem kontrollierten oder unkontrollierten Platz fliegt, ändert diese Ausnahme nicht."],
    7: ["Die Katalogfrage prüft Sprache und Geltungsgebiet: Mit BZF II ist VFR-Sprechfunk auf Deutsch in Deutschland abgedeckt. Eine deutsche Bodenfunkstelle macht englischen Funk mit BZF II nicht zulässig.", "Deutsch in Deutschland"],
    8: ["Drei Grenzen gehören zusammen: Sichtflug, Deutsch und Deutschland. Ein Instrumentenflug fällt auch bei deutschsprachigem Funk nicht unter BZF II."],
    9: ["In der Katalogfrage sind für VFR beide Sprachen gefordert; das deckt das BZF I ab. BZF II deckt nur Deutsch, BZF E nur Englisch ab.", "Deutsch und Englisch für VFR: BZF I."],
    10: ["Die Funkstelle gehört zum beweglichen Flugfunkdienst und befindet sich im Luftfahrzeug selbst. Eine Funkstelle am Flugplatz zählt daher nicht dazu, auch wenn sie mit Flugzeugen spricht."],
    11: ["Die Bodenfunkstelle ist die ortsfeste Seite im beweglichen Flugfunkdienst, nicht eine Stelle des festen Flugfernmeldedienstes. In Sonderfällen kann sie sich auch auf einem Schiff oder einer Plattform auf See befinden."],
    12: ["Bei der Blindsendung ist eine bestimmte Station gemeint, aber eine Funkverbindung kommt nicht zustande. Das unterscheidet sie von einer Rundsendung an alle Hörbereiten.", "Keine Verbindung, aber ein bestimmter Empfänger."],
    13: ["Der allgemeine Anruf richtet sich an alle hörbereiten Stationen auf derselben Frequenz. Beim Mehrfachanruf werden dagegen bestimmte Stationen einzeln genannt.", "„AN ALLE“ statt Rufzeichenliste"],
    14: ["Der Rollhalt schützt die Piste oder eine Hindernisbegrenzungsfläche. Ohne anderslautende Genehmigung wird dort gewartet; er ist weder ein Abstellplatz noch eine Freigabe zum Aufrollen.", "Rollhalt: warten, nicht aufrollen."],
    15: ["Eine Kontrollzone (CTR) umgibt einen Flugplatz und beginnt am Boden. Ein Kontrollbezirk (CTA) beginnt dagegen oberhalb der Erdoberfläche.", "CTR = Control Zone"],
    16: ["IMC bezeichnet Instrumentenwetterbedingungen, IFR dagegen die Instrumentenflugregeln. Das eine beschreibt das Wetter, das andere die Regeln, nach denen geflogen wird.", "Conditions ≠ Rules"],
    17: ["FIR steht für Flight Information Region: ein abgegrenztes Gebiet, in dem Fluginformations- und Flugalarmdienst bereitgestellt werden. Gemeint ist ein Luftraum, kein Radargerät.", "Region = Gebiet"],
    18: ["H24 heißt, dass der Dienst auch nachts weiterläuft. Anders als bei HJ endet der Betrieb nicht mit Sonnenuntergang.", "24 Stunden"],
    19: ["HX nennt weder eine feste Öffnungszeit noch Rund-um-die-Uhr-Betrieb. Aus dem Kürzel allein lässt sich nicht ablesen, ob der Dienst gerade verfügbar ist.", "HX: kein festes Stundenfenster."],
    20: ["Bei HJ geben Sonnenaufgang und Sonnenuntergang den Betriebszeitraum vor. Gemeint ist der helle Teil des Tages, nicht ein festes Uhrzeitfenster.", "J wie „jour“ (Tag)"],
    21: ["AIS ist der Flugberatungsdienst, der Luftfahrtinformationen wie das Luftfahrthandbuch bereitstellt. Nicht verwechseln mit FIS, dem Fluginformationsdienst während des Fluges."],
    22: ["SAR steht für Search and Rescue, also das Suchen und Retten in Notfällen. Radar kann dabei helfen, aber SAR bezeichnet den Dienst, nicht das Gerät.", "Search and Rescue"],
    23: ["UTC ist die gemeinsame Zeitbasis, damit beim Funk über Zeitzonen hinweg keine Ortszeiten verwechselt werden. „Zulu“ kennzeichnet dieselbe Zeitbasis, ist aber nicht das gefragte Kürzel."],
    24: ["ATIS sendet automatisch Informationen für An- und Abflüge an einem Flugplatz, etwa Betriebspiste und Wetter. Die Aussendung informiert, erteilt aber keine individuelle Freigabe.", "ATIS: Infos für An- und Abflug, keine Freigabe."],
    25: ["QFE ist der Druck am Bezugspunkt des Flugplatzes oder an der Bahnschwelle. Stellst du ihn am Höhenmesser ein, zeigt dieser am jeweiligen Bezugspunkt ungefähr null statt der Platzhöhe.", "QFE: null am Bezugspunkt"],
    26: ["Mit QNH zeigt der Höhenmesser am Flugplatz ungefähr dessen veröffentlichte Höhe über dem Meeresspiegel an. Anders als bei QFE ist der Flugplatz nicht der Nullpunkt."],
    27: ["Für eine Höhenangabe über NN ist QNH der passende Druckbezug. QFE würde die Höhe über dem Flugplatzbezugspunkt statt über dem Meeresspiegel liefern.", "QNH: Meeresspiegel als Bezug"],
    28: ["Mit QFE wird der Flugplatzbezugspunkt zur Null der Anzeige. QNH würde dagegen auch am Boden noch die Platzhöhe über dem Meeresspiegel anzeigen.", "QFE: Platz als Bezug"],
    29: ["QDM gibt den missweisenden Steuerkurs zur Station bei Windstille an. QDR zeigt in die Gegenrichtung, von der Station zum Flugzeug.", "QDM: zur Station"],
    30: ["„Missweisend“ legt magnetisch Nord als Bezug fest, „zur Station“ die Pfeilrichtung. Beides zusammen ergibt QDM, ohne Windvorhalt."],
    31: ["Beim QDR peilst du gedanklich von der Station zum Flugzeug, bezogen auf missweisend Nord. Mit rechtweisend Nord als Bezug wäre dieselbe Peilrichtung QTE.", "QDR: R wie Radial nach außen"],
    32: ["Steht das Flugzeug missweisend östlich der Station, lautet das QDR 090°. Das QDM zeigt umgekehrt zur Station, hier also 270°.", "QDR: von der Station weg. QDM: zur Station hin."],
    33: ["Peilfunkmeldungen liefern Richtungswerte für die Navigation. Ein QDM ist so ein Richtungswert; ein QNH ist dagegen eine Höhenmessereinstellung."],
    34: ["In der Rangfolge der Katalogfrage kommen Peilfunkmeldungen vor Flugsicherheitsmeldungen. Wetter- und Flugbetriebsmeldungen folgen erst danach.", "Not → Dringlichkeit → Peilfunk → Flugsicherheit."],
    35: ["Die Katalogfrage ordnet Kontrollmeldungen wie Kursanweisungen und Freigaben den Flugsicherheitsmeldungen zu. Sie lenken den Verkehr, statt etwa einen Peilwert zu liefern."],
    36: ["In der Katalogfrage geht es um eine Dringlichkeitsmeldung: Die Sicherheit ist betroffen, ohne dass sofortige Hilfe nötig ist. Ist sofortige Hilfe wegen schwerer oder unmittelbarer Gefahr nötig, handelt es sich um eine Notmeldung.", "„Sicherheit betroffen“ ist nicht automatisch „sofortige Hilfe nötig“."],
    37: ["In der Katalogfrage geht es um Ersatzteilversorgung, also um eine Flugbetriebsmeldung. Das Wort „dringend“ allein macht daraus keine Dringlichkeitsmeldung.", "Ersatzteil = Betrieb. „Dringend“ ist hier die Wortfalle."],
    38: ["Peilfunkmeldungen sind in der Katalogfrage zulässig, weil sie einen Navigationswert liefern. „Vom Luftfahrzeughalter“ allein bezeichnet dagegen nur den Absender, keine zulässige Meldungsart."],
    39: ["In der Katalogfrage ist die private Taxibestellung unzulässig. Die genannte Ankunftszeit macht aus dem persönlichen Wunsch keine betriebliche Flugfunkmeldung."],
    40: ["Die Katalogfrage stuft die Bitte um Radarführung als Flugsicherheitsmeldung ein: Der Pilot will sicher am Gewitter vorbeigeführt werden, nicht bloß Wetterdaten erhalten.", "„Radarführung erbeten“: Du fragst nach Hilfe beim Umfliegen, nicht nach Wetterdaten."],
    41: ["Eine Startfreigabe steuert unmittelbar, wer die Piste zum Start benutzen darf. In der Katalogfrage ist sie daher eine Flugsicherheitsmeldung, keine organisatorische Flugbetriebsmeldung."],
    42: ["In der Rangfolge der Katalogfrage steht die QDM-Anfrage als Peilfunkmeldung vor „START FREI“, einer Flugsicherheitsmeldung. Entscheidend ist die Meldungsart, nicht wie dringend der Wortlaut klingt."],
    43: ["Beide Rollanweisungen der Katalogfrage lenken Bewegungen am Boden und fallen damit in dieselbe Meldungsart. Eine andere Piste oder Rollstrecke ändert den Rang nicht."],
    44: ["Ist die Stunde eindeutig, genügen die zwei Minutenziffern: 13:07 UTC wird zu „null sieben“. Bei Verwechslungsgefahr werden auch die Stunden genannt.", "„Verwechslungen ausgeschlossen“ → nur Minuten, zweistellig."],
    45: ["Das ICAO-Alphabet ergibt DELTA ECHO JULIETT FOXTROT CHARLIE. Besonders F braucht das ganze Wort FOXTROT, nicht die Kurzform FOX."],
    46: ["DIJYF wird als DELTA INDIA JULIETT YANKEE FOXTROT buchstabiert. Die Reihenfolge bleibt die des Rufzeichens: erst I wie INDIA, dann J wie JULIETT und Y wie YANKEE.", "J = Juliett, Y = Yankee"],
    47: ["In der Katalogfrage ist 3500 Fuß eine Höhe aus ganzen Tausendern und Hundertern: „drei tausend fünf hundert Fuß“. Anders als bei einem QNH werden hier die beiden Nullen nicht einzeln gesprochen.", "Höhe 3500: Tausender und Hunderter. QNH 1001: einzelne Ziffern."],
    48: ["Beim QNH 1001 spricht man in der Katalogfrage jede Ziffer: „QNH eins null null eins“. „Ein tausend“ ist die Ausnahme für genau 1000 hPa.", "1001 hat am Ende eine Eins: Ziffer für Ziffer."],
    49: ["In der Katalogfrage bleiben alle sechs Ziffern und das Komma hörbar: „eins zwo null Komma zwo sieben fünf“. Kürzen würde hier eine für den Kanal erforderliche Stelle entfernen.", "Die verräterischen Stellen: „Komma“ und die letzte Fünf."],
    50: ["In der Katalogfrage soll die Stunde eindeutig sein; deshalb wird 13:18 vollständig als „eins drei eins acht“ gesendet, nicht als zwei gesprochene Zahlenblöcke.", "Stunde + Minute, Ziffer für Ziffer"],
    51: ["In der Katalogfrage kennzeichnet ROLLKONTROLLE die Stelle für Bewegungen auf dem Rollfeld. VORFELD bezeichnet eine eigene Funktion auf dem Vorfeld."],
    52: ["In der Katalogfrage ist TURM das Rufzeichen der Flugplatzkontrolle für die Platzrunde. Anders als ROLLKONTROLLE ist hier die Lenkung des Verkehrs in der Luft gefragt."],
    53: ["Beim unkontrollierten Landeplatz kommt im Katalog nach dem Ortsnamen der Zusatz „RADIO“. „TURM“ würde dagegen eine Flugplatzkontrollstelle bezeichnen."],
    54: ["Bei der Bodenfunkstelle eines Segelfluggeländes folgt im Katalog auf den Geländenamen „SEGELFLUG“. Der Zusatz gehört zur Bodenstelle, unabhängig vom Muster des anrufenden Luftfahrzeugs."],
    55: ["Der Fluginformationsdienst der Flugsicherung verwendet den Rufzeichenzusatz „INFORMATION“. Im Funkrufzeichen wird das Wort nicht zu „INFO“ verkürzt."],
    56: ["Bei „INFORMATION“ kannst du Flugplatzwetter erfragen. Start- und Landefreigaben sowie Rollanweisungen sind dagegen Sache der Flugverkehrskontrolle.", "Wetter ist eine Auskunft, keine Freigabe."],
    57: ["Beim Erstanruf nennst du die Bodenstelle, damit klar ist, wen du rufst. Erst im laufenden Funkgespräch darf ihr Rufzeichen entfallen.", "Bodenrufzeichen weglassen ≠ eigenes Rufzeichen kürzen."],
    58: ["Beim kennzeichenbasierten Rufzeichen verwendest du das vollständige Eintragungszeichen des Luftfahrzeugs, etwa D-EKMG. Weder der Mustername noch eine Flugnummer gehört zu dieser Rufzeichenform."],
    59: ["Den Typ des Rufzeichens wechselst du im Flug nicht eigenmächtig. Vorübergehend ist das nur auf Anweisung der Flugverkehrskontrolle aus Sicherheitsgründen zulässig, etwa um Verwechslungen zu vermeiden."],
    60: ["Beim Kürzen eines Rufzeichens aus dem Eintragungszeichen bleibt das erste Zeichen stehen, dazu kommen mindestens die letzten beiden Zeichen. Aus D-EKMG kann so D-MG werden.", "Vorne eins, hinten mindestens zwei."],
    61: ["Du übernimmst die Kurzform erst, wenn dich die Bodenfunkstelle damit angerufen hat. Eine hergestellte Funkverbindung allein reicht dafür nicht.", "Die Bodenstelle kürzt zuerst."],
    62: ["Auch Sichtflüge werden in Klasse C von der Flugverkehrskontrolle betreut. Die zuständige Kontrollstelle ist deshalb dein Funkpartner für Freigaben und Anweisungen."],
    63: ["Für aktuelle Wetter- oder Verkehrshinweise im Flug kannst du den Fluginformationsdienst (FIS) rufen. Solche Auskünfte ersetzen keine Flugverkehrskontrollfreigabe."],
    64: ["Weißt du, dass du gemeint bist, hast aber das Rufzeichen des Absenders nicht verstanden, frage mit „WIEDERHOLEN SIE IHR RUFZEICHEN“ gezielt danach.", "Absender unklar: nachfragen. Empfänger unklar: abwarten."],
    65: ["Mit „WIEDERHOLEN SIE WÖRTLICH“ fordert die Stelle ein vollständiges Zurücklesen an. Eine bloße Bestätigung zeigt nicht, welche Angaben der Pilot verstanden hat."],
    66: ["Mit „POSITIV“ beantwortest du eine Ja-Nein-Frage mit Ja. „VERSTANDEN“ quittiert dagegen den Empfang der Meldung.", "POSITIV = Ja."],
    67: ["Wird eine angefragte Erlaubnis abgelehnt, lautet die Sprechgruppe „NEGATIV“. Damit wird die Anfrage verneint, nicht bloß ein Übermittlungsfehler angezeigt."],
    68: ["„VERSTANDEN“ quittiert den vollständigen Empfang der letzten Meldung. Es sagt weder die Ausführung zu noch ersetzt es ein vorgeschriebenes Zurücklesen.", "VERSTANDEN = erhalten. WILCO = handle danach."],
    69: ["Hast du den Funkspruch akustisch verstanden, zweifelst aber an einer Angabe, fragst du mit „BESTÄTIGEN SIE …“ nach. Du willst wissen, ob die Angabe stimmt, nicht nur, wie sie lautete.", "Inhalt zweifelhaft: bestätigen lassen."],
    70: ["1013,2 hPa ist der Standarddruck. Bei einer Anzeige von 7500 ft ergibt sich FL 75, keine Höhenangabe über dem Meer oder Boden.", "Standarddruck: Fußanzeige durch 100 teilen."],
    71: ["Korrigiere einen eigenen Übermittlungsfehler mit „BERICHTIGUNG“ und nenne danach den richtigen Wert, hier QNH 1002. „ICH WIEDERHOLE“ allein kündigt keine Korrektur an.", "Ich ändere meinen Wert → BERICHTIGUNG."],
    72: ["„FREI“ erlaubt die konkrete Handlung zu den genannten Bedingungen, etwa die Landung auf einer bestimmten Piste. „POSITIV“ ist dagegen nur ein Ja."],
    73: ["„SQUAWK“ weist dich an, am Transponder den genannten Modus oder Code zu schalten. Mit dem Sprechfunkkanal hat die Anweisung nichts zu tun."],
    74: ["Mit „WILCO“ sagst du, dass du die Meldung verstanden hast und entsprechend handeln wirst. Es ist mehr als eine Empfangsquittung.", "WILCO = will comply."],
    75: ["Bei „MONITOR“ hörst du auf der genannten Frequenz mit. Anders als „RUFEN SIE“ verlangt die Anweisung keinen eigenen Anruf.", "MONITOR: mithören, nicht anrufen."],
    76: ["„STARTE DURCH“ bestätigt die konkrete Handlung. „PISTE BLOCKIERT“ nennt den Grund für die Anweisung und gehört nicht in diese Bestätigung."],
    77: ["Mit „DEKMG HALTE“ bestätigst du, dass du an deiner Position bleibst. Die vorige Startfreigabe gilt nicht mehr."],
    78: ["Lies die Startfreigabe mit Rufzeichen, Piste 24 und „START FREI“ zurück. So kann der Turm erkennen, ob du auch die richtige Piste verstanden hast.", "Zur Startfreigabe gehört die Piste."],
    79: ["„ABFLUGBEREIT“ meldet dem Turm, dass deine Vorbereitungen abgeschlossen sind. Erst „START FREI“ ist die Freigabe zum Start.", "Bereit ist nicht frei."],
    80: ["Nach „SQUAWK“ ist 1352 der vierstellige Code, den du am Transponder einstellst. Die Zahl bezeichnet weder eine Funkfrequenz noch Ziffern für eine Peilung.", "SQUAWK + vier Ziffern: Transponder, kein Kanalwechsel."],
    81: ["Denk dir eine Uhr mit zwölf Uhr voraus und neun Uhr links querab. Zehn Uhr liegt dazwischen, also links voraus.", "12 vorn, 9 links, 3 rechts."],
    82: ["Mit dem Einleitungsanruf eröffnest du den Funkkontakt zur Station. Im laufenden Gespräch setzt du ihn nicht vor jeder weiteren Meldung ab."],
    83: ["Beim Einleitungsanruf steht die gerufene Station vor dem eigenen vollständigen Rufzeichen: „AACHEN RADIO, DELID“. Zusätze wie „HIER“ oder „VON DER“ brauchst du dafür nicht.", "Erst wen du rufst, dann wer du bist."],
    84: ["Einen allgemeinen Anruf bestätigst du nicht. Würden alle Hörbereiten antworten, würden sich ihre Funksprüche leicht überlagern."],
    85: ["„AN ALLE“ richtet den Anruf an jede hörbereite Funkstelle auf der Frequenz, nicht an einzeln genannte Empfänger. „ENDE“ zeigt hier, dass keine Antwort erwartet wird."],
    86: ["Beim Mehrfachanruf werden mehrere Empfänger einzeln mit ihrem Rufzeichen genannt und gemeinsam angesprochen. Anders als bei „AN ALLE“ ist der Empfängerkreis damit festgelegt."],
    87: ["Alle genannten Funkstellen bestätigen nacheinander in der Reihenfolge, in der sie gerufen wurden. Damit antworten sie nicht gleichzeitig.", "Reihenfolge beim Rufen = Reihenfolge beim Antworten."],
    88: ["Wenn du nicht sicher bist, ob dein eigenes Rufzeichen gemeint war, warte auf die Wiederholung. Ein voreiliger Funkspruch könnte die Antwort des tatsächlich gerufenen Piloten überdecken."],
    89: ["Wähle zuerst die richtige Frequenz und höre vor dem Senden kurz mit. So sprichst du nicht in einen laufenden Funkspruch hinein.", "Einstellen, zuhören, dann senden."],
    90: ["Im abgefragten CTR-Verfahren nimmst du spätestens fünf Minuten vor Erreichen des Pflichtmeldepunkts Funkkontakt zur zuständigen Kontrollstelle auf. Der Vorlauf gibt dir Zeit für die Einflugfreigabe, die der Funkkontakt allein nicht ersetzt."],
    91: ["Für den VFR-Sprechfunk ist im deutschen Katalog ab FL 100 Englisch vorgesehen. Die Schwelle schließt FL 100 selbst ein.", "„In und oberhalb“ schließt FL 100 ein."],
    92: ["Bestätige noch auf dem bisherigen Kanal mit „DGIGA, RUFE 121,280“, damit die Kontrollstelle den neuen Kanal prüfen kann. Der Anruf bei HAMBURG TURM folgt erst nach dem Wechsel.", "Erst zurücklesen, dann wechseln und rufen."],
    93: ["In C und D sind auch VFR-Flüge kontrolliert, deshalb bleibst du auf der zugewiesenen Frequenz durchgehend hörbereit. Ein einmaliger Funkkontakt genügt nicht."],
    94: ["In der kontrollierten Platzrunde hörst du die Frequenz der Flugplatzkontrollstelle ständig mit, damit der Turm dich jederzeit erreichen kann. Das bedeutet nicht, dass jeder Abschnitt der Platzrunde zu melden ist."],
    95: ["Im Katalog ist Nacht-VFR in G außerhalb einer RMZ die Ausnahme von der ständigen Hörbereitschaft. Das hebt die separate Nachtflugregel zum Zweiwegfunk bei verfügbarer Frequenz nicht auf.", "Achte in der Antwort auf „außerhalb RMZ“."],
    96: ["In Klasse C musst du als VFR-Pilot auch zwischen eigenen Funksprüchen auf der zugewiesenen Frequenz erreichbar bleiben. In E oder G folgt eine solche Pflicht nicht schon aus der Luftraumklasse."],
    97: ["Am kontrollierten Flugplatz gilt die vorherige Genehmigung per Funk oder Zeichen nicht nur für Start und Landung, sondern auch fürs Rollen. Erfasst sind ebenso Bewegungen, die damit zusammenhängen."],
    98: ["Beim Sichtflug am kontrollierten Flugplatz oder in dessen Umgebung hörst du die vorgesehene Frequenz ständig ab. Ist das nicht möglich, achtest du auf Anweisungen durch Licht- und Bodensignale sowie Zeichen."],
    99: ["„HÖRE SIE ZWO“ bedeutet „zeitweise verständlich“: Der Spruch ist nur abschnittsweise zu verstehen. Das ist etwas anderes als „schwer verständlich“ auf Stufe drei.", "Zwo: nur zwischendurch verständlich."],
    100: ["„HÖRE SIE DREI“ bedeutet „schwer verständlich“. Die Schwierigkeit beim Verstehen ist hier entscheidend, nicht das nur zeitweise Verstehen der Stufe zwei.", "Drei: mit Mühe."],
    101: ["„HÖRE SIE VIER“ meldet, dass sich der Funkspruch ohne besondere Mühe verstehen lässt. Die Bezeichnung lautet „verständlich“, noch nicht „sehr gut verständlich“."],
    102: ["„HÖRE SIE FÜNF“ ist die höchste Stufe: „sehr gut verständlich“. Bewertet wird, wie klar du die Wörter verstehst, nicht wie laut das Signal ist.", "Anders als in der Schule: Fünf ist am besten."],
    103: ["Für die Stufe „verständlich“ antwortest du mit „HÖRE SIE VIER“. Die Zahl gehört zur standardisierten Rückmeldung und wird nicht durch „laut und deutlich“ ersetzt."],
    104: ["Bei „schwer verständlich“ lautet die Rückmeldung „HÖRE SIE DREI“. „HÖRE SIE ZWO“ bezeichnet dagegen eine nur zeitweise verständliche Sendung."],
    105: ["„RADIO CHECK“ kennzeichnet den Funktest. Davor nennst du das Rufzeichen der gerufenen Stelle und dein eigenes, danach den benutzten Kanal.", "Gerufene Stelle → eigenes Rufzeichen → RADIO CHECK → Kanal."],
    106: ["„START FREI“ ist eine Startfreigabe und wird zusammen mit der Pistenbezeichnung zurückgelesen. Ein bloßer Empfangsvermerk reicht nicht.", "Freigabe zurücklesen, bloßen Hinweis davon unterscheiden."],
    107: ["Eine per Funk von der Kontrolle übermittelte Höhenmessereinstellung wie das QNH liest du mit dem genauen Zahlenwert zurück. Schon ein Zahlendreher verändert die angezeigte Höhe."],
    108: ["Lies beim angeordneten Frequenzwechsel den neu zugeteilten Funkkanal zurück. So kann die abgebende Stelle eine falsch verstandene Zahl korrigieren, bevor du wechselst."],
    109: ["Du wiederholst die sicherheitsrelevanten Teile der Kontrollfreigabe mit deinem Rufzeichen. Das Rufzeichen allein oder ein Klick mit der Sprechtaste zeigt nicht, was du verstanden hast."],
    110: ["Lies die Anweisungen zurück: geradeaus auf 3000 Fuß, erst dann nach rechts, Piste 22 und Startfreigabe. Der Wind ist hier eine Information und wird nicht zurückgelesen.", "Zurücklesen: Handlung, Höhe, Kurve, Piste und Freigabe. Nicht der Wind."],
    111: ["Achte auf die sicherheitsrelevanten Angaben: Freigaben, Piste, QNH, SSR-Code, zugewiesener Kanal sowie Steuerkurs, Höhe und Geschwindigkeit. Rollanweisungen müssen mindestens eindeutig bestätigt werden; für Pistenanweisungen gilt die Rücklesepflicht."],
    112: ["Beim VFR-Einflug in Luftraum D sind Standortmeldungen typisch, etwa an den veröffentlichten Pflichtmeldepunkten einer Kontrollzone. Die Positionsmeldung ersetzt die Einflugfreigabe nicht."],
    113: ["Eine Freigabe zum Einflug oder zur Platzrunde hebt die Meldung am Pflichtmeldepunkt nicht automatisch auf. Melde den Überflug, sofern die zuständige Kontrollstelle nicht ausdrücklich darauf verzichtet.", "Freigabe ist kein Meldeverzicht."],
    114: ["Bei einem VFR-Flug am Tag meldest du der zuständigen Kontrollstelle deine Position beim Überflug eines vorgeschriebenen Pflichtmeldepunkts, sofern die Meldung nicht erlassen wurde."],
    115: ["Meldest du genau beim Überflug, kann die Zeitangabe entfallen: Der Funkspruch markiert dann den Zeitpunkt. Rufzeichen, Standort und Flughöhe bleiben in der regulären Meldung.", "Meldung genau jetzt → Zeit steckt im Funkspruch."],
    116: ["Für die kurze Standortmeldung in der Platzrunde nennst du Rufzeichen und Standort, etwa „Gegenanflug Piste zwo vier“. Höhe und Uhrzeit gehören nicht zur Standard-Kurzmeldung."],
    117: ["Das ausgefüllte Dreieck kennzeichnet den Pflichtmeldepunkt. Seine Meldung ist beim Überflug grundsätzlich fällig, sofern sie nicht ausdrücklich erlassen wurde.", "Volles Dreieck = Pflichtmeldung."],
    118: ["Das nur umrandete Dreieck kennzeichnet den Bedarfsmeldepunkt. Anders als beim ausgefüllten Pflichtmeldepunkt meldest du hier auf Anforderung.", "Umrandet = auf Anforderung; ausgefüllt = Pflicht."],
    119: ["Im Katalogfall kann die erwartete Landezeit per Funk gemeldet werden, wenn das Luftfahrzeug bereits in der Platzrunde ist und die Landung sichergestellt erscheint. Das ist kein pauschaler Ersatz für eine erforderliche Landemeldung."],
    120: ["Nach dem Start an einem unkontrollierten Platz mit aufgegebenem Flugplan geht die Startmeldung per Funk an die zuständige Kontrollstelle oder an den zuständigen Fluginformationsdienst (FIS) zur Weiterleitung an das AIS-C."],
    121: ["Eine Startmeldung per Funk verbindet die Luftfahrzeugkennung mit Startflugplatz, tatsächlicher Startzeit in UTC und Zielflugplatz. Gefragt ist die tatsächliche, nicht die geplante Abflugzeit.", "Wer – wo gestartet – wann – wohin?"],
    122: ["„Scattered“ (SCT) bedeutet, dass die Wolkenschicht drei bis vier Achtel des Himmels bedeckt: höchstens die Hälfte.", "SCT endet bei vier Achteln, also bei der Hälfte."],
    123: ["„Broken“ (BKN) steht für fünf bis sieben Achtel Wolkenbedeckung: mehr als die Hälfte, aber nicht vollständig bedeckt.", "BKN beginnt oberhalb der Hälfte, hört vor 8/8 auf."],
    124: ["„Overcast“ (OVC) heißt acht von acht Achteln. In der gemeldeten Schicht bleibt kein Teil des Himmels frei."],
    125: ["Drei bis vier Achtel werden als „lockere Bewölkung“ gemeldet, auf Englisch „scattered“ (SCT). Ab fünf Achteln beginnt BKN."],
    126: ["Fünf bis sieben Achtel heißen „durchbrochen bewölkt“ oder „broken“ (BKN). Erst acht Achtel sind „bedeckt“ (OVC)."],
    127: ["Ein bis zwei Achtel entsprechen „gering bewölkt“ oder „few“ (FEW). Die Wolken bedecken höchstens ein Viertel des Himmels.", "FEW 1–2, SCT 3–4, BKN 5–7, OVC 8."],
    128: ["Im Katalog sind 10 km Sicht und 5000 ft AGL die Schlüsselwerte. Vollständig gilt für CAVOK auch: keine zu meldende Mindestsicht, kein signifikantes Wetter, keine Wolken unter der höheren Grenze aus 5000 ft AGL und höchster Sektormindesthöhe sowie keine CB oder TCU.", "10 km ist der Sichtwert; 5000 ft ist der Wolkenwert."],
    129: ["Die Katalogregel für Sichtangaben: unter 5 km in Metern, größere Werte in Kilometern. In Wettermeldungen wird die Pistensichtweite separat als RVR in Metern codiert."],
    130: ["3 km Bodensicht liegen unter der 5-km-Grenze und werden deshalb als „SICHT DREI TAUSEND METER“ gefunkt.", "3 km sind weniger als 5 km → 3000 Meter."],
    131: ["VOLMET ist eine Wetterrundsendung für Luftfahrzeuge im Flug, die Wettermeldungen ausgewählter Flugplätze verbreitet. Anders als ATIS liefert sie keine örtlichen Start- und Landeinformationen.", "VOLMET: Wetter für mehrere Plätze; ATIS: örtliche Betriebsinfos."],
    132: ["Wenn der Flugplatz ATIS anbietet, kannst du sein aktuelles Platzwetter im Flug aus der laufenden Aussendung abhören, ohne es einzeln zu erfragen."],
    133: ["ATIS bündelt örtliche Informationen für An- und Abflüge nach VFR und IFR, etwa Betriebspiste, Wetter und QNH. Die Aussendung informiert, erteilt dir aber keine Freigabe."],
    134: ["Der Katalog fragt nach dem dort genannten Sendeplan: SIGMET auf FIS zur vollen und halben Stunde. Im Betrieb gelten die aktuell veröffentlichten FIS-Angaben und SIGMET-Meldungen."],
    135: ["SIGMET warnt vor beobachteten oder erwarteten gefährlichen Wettererscheinungen auf der Strecke, etwa eingelagerten Gewittern, starker Turbulenz oder starker Vereisung. Es ist keine Routinewettermeldung für einen einzelnen Flugplatz."],
    136: ["Nach MAYDAY nennst du, soweit möglich, die gerufene Stelle, dein Rufzeichen, die Art der Notlage, deine Absicht sowie aktuelle Position, Höhe und Steuerkurs.", "Wer ruft, was ist los, was ist geplant, wo und wohin?"],
    137: ["MAYDAY steht für eine schwere und/oder unmittelbare Gefahr, die sofortige Hilfe erfordert. Bei einem dringenden Sicherheitsproblem ohne sofortigen Hilfebedarf ist PAN PAN das passende Signal.", "„Sofortige Hilfe“ ist der entscheidende Teil."],
    138: ["Setze den Notruf zunächst auf der gerade benutzten Flugfunkfrequenz ab. Ist dort keine Hilfe erreichbar oder ist ein Wechsel sinnvoll, kommt die internationale Notfrequenz 121,500 MHz infrage."],
    139: ["Am Anfang des ersten Notrufs steht MAYDAY, vorzugsweise dreimal gesprochen. Wiederholt wird das Signal, nicht die gesamte Notmeldung.", "Im Notruf MAYDAY, nicht PAN PAN."],
    140: ["Das im Sprechfunk gesprochene „MAYDAY“ ist das Notsignal. „PAN PAN“ kündigt dagegen Dringlichkeitsverkehr an."],
    141: ["Ein Dringlichkeitsanruf beginnt mit „PAN PAN“, vorzugsweise dreimal als vollständiges Wortpaar. „MAYDAY“ ist dem Notverkehr vorbehalten.", "Drei Wortpaare, nicht drei einzelne PAN."],
    142: ["PAN PAN zeigt ein dringendes Sicherheitsproblem an, bei dem noch keine sofortige Hilfe nötig ist. Der Dringlichkeitsverkehr hat Vorrang vor Routineverkehr, aber nicht vor Notverkehr."],
    143: ["7700 ist der allgemeine Transpondercode für eine Notlage. Ein bereits zugewiesener Code kann nach den dafür geltenden Regeln beibehalten werden."],
    144: ["Ein empfangener Mode-A-Code 7700 signalisiert der Flugsicherung eine Notlage, verrät aber nicht deren Ursache. Der Code für einen Funkausfall ist 7600."],
    145: ["Der Katalog fragt nach dem Fall ohne erhaltene und bestätigte CTR-Freigabe: wenn möglich 7600 schalten, am nächstgelegenen geeigneten Platz landen und die Landezeit schnellstmöglich melden. Nicht mit der bereits bestätigten Freigabe in Frage 206 verwechseln.", "„Vor“ Erhalt oder Bestätigung unterscheidet diese Frage von 206."],
    146: ["Bei der Blindsendung wird die vollständige Meldung zweimal gesendet, nicht nur das Rufzeichen. Eine Empfangsbestätigung steht gerade nicht zur Verfügung."],
    147: ["Der gefragte Zusatz ist der Zeitpunkt der nächsten beabsichtigten Sendung. SERA nennt diese Angabe ausdrücklich für die Blindsendung bei Empfängerausfall.", "Gesucht ist die nächste Sendezeit, nicht ein drittes „BLINDSENDUNG“."],
    148: ["Der Transpondercode für den Ausfall der Funkverbindung im VFR-Fall ist Mode A 7600. Ein einzelner unbeantworteter Anruf ist noch kein bestätigter Funkausfall.", "7600: Funk weg. 7700: Notlage."],
    149: ["Mit 7600 erkennt die Flugsicherung den Verlust der Luft-Boden-Funkverbindung, auch wenn du sie nicht per Sprechfunk erreichen kannst. Der Code ist weder Einflugfreigabe noch Bitte um Landeanweisungen."],
    150: ["Im Katalogvergleich stehen Funkanweisungen grundsätzlich vor Licht- und Bodensignalen. Ein auf das Luftfahrzeug gerichteter roter Feuerwerkskörper bedeutet aber: vorerst nicht landen, auch mit früherer Freigabe."],
    151: ["Die abgefragte Ausnahme ist der rote Feuerwerkskörper, nicht ein rotes Dauer- oder Blinklicht. Auch mit einer früheren Landefreigabe darfst du dann vorerst nicht landen.", "Roter Feuerwerkskörper ≠ rotes Lampensignal."],
    152: ["Von den aufgezählten Signalen stehen Funkanweisungen grundsätzlich an erster Stelle. Die gesonderte Ausnahme für einen auf das Luftfahrzeug gerichteten roten Feuerwerkskörper bleibt bestehen."],
    153: ["Das UKW-Band für den zivilen Flugsprechfunk reicht von 117,975 bis 137,000 MHz. Das darunterliegende Band ab 108 MHz wird für Flugnavigation verwendet."],
    154: ["Im unteren Luftraum kommen 8,33 kHz und für bestimmte Anwendungen weiterhin 25 kHz Kanalabstand vor. Das engere Raster schafft mehr Kanäle im selben Frequenzband."],
    155: ["Flugsprechfunk ist Wechselsprechverkehr: Du sendest mit gedrückter Sprechtaste, danach hörst du wieder. Gleichzeitiges Senden auf demselben Kanal kann Meldungen überlagern.", "Drücken zum Sprechen, loslassen zum Hören."],
    156: ["121,500 MHz ist die internationale UKW-Notfrequenz, auch „Guard“ genannt. Sie ist kein Kanal für Routinegespräche oder Funktests.", "121,500 MHz → Notfrequenz."],
    157: ["118,305 ist die passende Kanalbezeichnung für „TURM“ im Katalogbeispiel, während 121,500 MHz die Notfrequenz ist. Der tatsächlich zu nutzende Turmkanal steht in den aktuellen Flugplatzinformationen."],
    158: ["134,555 ist die Bezeichnung eines 8,33-kHz-Kanals, dessen Träger auf 134,550 MHz liegt. Die Notfrequenz 121,500 MHz bleibt im 25-kHz-Raster.", "Kanalzahl ist nicht gleich Trägerfrequenz."],
    159: ["Klemmt die Sprechtaste, kann der Sender auf Sendung bleiben. Schon der Dauerträger blockiert den Kanal, auch wenn niemand spricht.", "Sprechtaste klemmt → Dauerträger."],
    160: ["UKW-Wellen breiten sich im Flugfunk überwiegend entlang der direkten Verbindung zwischen den Antennen aus, ähnlich wie Licht. Eine Rückkehr über die Ionosphäre ist nicht der normale Ausbreitungsweg.", "Funk entlang der Sichtlinie."],
    161: ["Mit größerer Flughöhe reicht die Funkverbindung meist weiter. Berge und Geländekanten können sie dagegen auch auf kurze Distanz abschatten."],
    162: ["Die Verbindung zum Turm ist am ehesten gut, wenn die Station nahe liegt und die Flughöhe einen freien Funkweg ermöglicht. Im Tal kann selbst ein naher Turm abgeschattet sein.", "Nah allein reicht nicht: kein Funkschatten."],
    163: ["Über flachem Gelände sind in FL 65 rund 95 NM zu erwarten. Der Funkhorizont hängt von den Antennenhöhen ab, daher ist das ein Richtwert und keine Empfangsgarantie."],
    164: ["Unter die Flugverkehrsdienste fallen Flugverkehrskontrolle, Flugalarmdienst, Fluginformationsdienst und Flugverkehrsberatungsdienst. Der Flugalarmdienst alarmiert bei Bedarf den Such- und Rettungsdienst, ist aber nicht selbst der Rettungsdienst.", "Alarmdienst löst die Rettung aus; SAR führt sie durch."],
    165: ["Hier fragt der Katalog nach Flugplanmeldungen: FIS kann sie im Flug entgegennehmen und weiterleiten. FIS kann auch Wetterinformationen geben, erteilt aber nicht selbst Kontrollfreigaben."],
    166: ["Den zivilen Luftverkehr lenken die dafür zugelassenen Flugsicherungsorganisationen. Das Bundesaufsichtsamt für Flugsicherung zertifiziert und beaufsichtigt sie, statt selbst den Verkehr zu lenken."],
    167: ["Die Frage meint FIS als Information für Luftfahrzeuge im Flug. Das ist etwas anderes als die Flugberatung für die Vorbereitung am Boden."],
    168: ["Der verantwortliche Pilot muss jeden Flug vorbereiten. Das gilt auch für einen kurzen Platzrundenflug und unabhängig von Antriebsart oder Erfahrung."],
    169: ["Vor Flügen über die Flugplatzumgebung hinaus und vor jedem IFR-Flug sind die verfügbaren aktuellen Wetterberichte und Vorhersagen sorgfältig zu prüfen. Damit ist nicht zwingend ein persönliches Beratungsgespräch gemeint."],
    170: ["Flugfunk und Flugpläne verwenden UTC als gemeinsame Zeitbasis. Ortszeit und Sommerzeit des jeweiligen Landes spielen dafür keine Rolle."],
    171: ["Horizontale Fluggeschwindigkeiten werden üblicherweise in Knoten (kt) angegeben. Ein Knoten entspricht einer Seemeile pro Stunde.", "Knoten: Strecke pro Stunde. Fuß pro Minute: Höhenänderung."],
    172: ["Die Steig- oder Sinkrate beschreibt die Höhenänderung pro Zeit und wird üblicherweise in Fuß pro Minute (ft/min) angegeben. Knoten bezeichnen hier nicht die Vertikalgeschwindigkeit."],
    173: ["Flughöhen wie 2.500 Fuß werden im deutschen Flugfunk üblicherweise in Fuß (ft) statt in Metern angegeben. Eine Flugfläche wird dagegen mit ihrer FL-Kennzahl gemeldet."],
    174: ["Navigationsentfernungen werden in Seemeilen (NM) angegeben, bei Bedarf auf Zehntel genau. Knoten messen dagegen Geschwindigkeit, nicht Strecke.", "NM für Strecke, kt für Tempo."],
    175: ["Der Luftdruck, etwa beim QNH, wird im deutschen Flugfunk in Hektopascal (hPa) angegeben. Ein Millibar ist gleich groß, aber nicht die hier verwendete Bezeichnung."],
    176: ["Über Städten ist das höchste Hindernis im Umkreis von 600 m der Bezugspunkt. Die im Katalog gefragte Höhe liegt 300 m (1000 ft) darüber, nicht bloß 300 m über ebenem Grund.", "600 m im Kreis, 300 m nach oben."],
    177: ["Im Katalogfall zählt ein Umkreis von 150 m (500 ft) um das Luftfahrzeug. Liegt darin ein höheres Hindernis, sind 500 ft über dessen Spitze die maßgebliche Höhe.", "150/150: Höhe und Radius in Metern."],
    178: ["Droht bei der Begegnung auf Gegenkurs ein Zusammenstoß, weichen beide nach ihrer jeweils eigenen rechten Seite aus. Das gilt auch für Motorflugzeug und Segelflugzeug.", "Gegenkurs: beide rechts."],
    179: ["Auf sich kreuzenden Kursen weichen motorgetriebene Luftfahrzeuge einem Luftfahrzeug mit Schleppanhang aus, etwa einem Bannerschlepper. Daraus folgt kein pauschaler Vorrang vor jedem anderen Luftfahrzeug."],
    180: ["Mit laufendem Motor greift für den Motorsegler hier nicht der Vorrang eines Segelflugzeugs. Er muss ausweichen, weil das andere Flugzeug aus seiner Sicht von rechts kommt.", "Aus Sicht des Motorseglers kommt der andere von rechts."],
    181: ["Im abgefragten Fall einer Annäherung zur Landung hat das tiefer fliegende Luftfahrzeug Vorrang. Das berechtigt nicht dazu, sich vor bereits im Endanflug befindlichen Verkehr zu setzen."],
    182: ["Für die Katalogfrage ist die Nacht der Auslöser, nicht erst eine Kombination aus Nacht und schlechter Sicht. Positionslichter machen die Ausrichtung für andere erkennbar."],
    183: ["Zusammenstoß-Warnlichter sollen ein Luftfahrzeug auffällig machen. Sind sie vorhanden, werden sie im Flug grundsätzlich am Tag und in der Nacht geführt."],
    184: ["Das rote Quadrat mit gelbem Diagonalkreuz in der Signalfläche kündigt ein länger dauerndes Landeverbot an. Nur ein gelber Diagonalstreifen bedeutet dagegen besondere Vorsicht beim Anflug oder bei der Landung."],
    185: ["Die rein weiße Hantel in der Signalfläche beschränkt Start, Landung und Rollen auf die dafür vorgesehenen Pisten und Rollbahnen. Bei einer Hantel mit schwarzen Querstreifen gilt die Beschränkung nur für Start und Landung."],
    186: ["Beim Lande-T zeigt der Längsbalken die Achse. Für Start und Landung verläuft die Bewegungsrichtung entlang dieser Achse auf den Querbalken zu.", "Am Stiel entlang zum Querbalken."],
    187: ["Die Zahl an der senkrechten Tafel beim Turm nennt die missweisende Startrichtung, auf volle Zehnergrade gerundet. Eine „27“ steht dort also für etwa 270°."],
    188: ["Der ausgelegte Rechtspfeil schreibt vor der Landung und nach dem Start Rechtskurven vor. Er gibt keine Rollrichtung vor.", "Der Pfeil betrifft die Platzrunde, nicht das Rollen."],
    189: ["Richtet der Turm grünes Dauerlicht auf ein fliegendes Luftfahrzeug, ist die Landung freigegeben. Grünes Blinken ist im Flug noch keine Landefreigabe.", "Grün dauerhaft in der Luft → Landung frei."],
    190: ["Rotes Dauerlicht vom Turm heißt in der Luft: anderem Verkehr Vorrang lassen und in der Platzrunde bleiben. Die Unbenutzbarkeit des Flugplatzes zeigt dagegen rotes Blinken an."],
    191: ["Grünes Blinken vom Turm fordert das fliegende Luftfahrzeug zur Rückkehr für die Landung auf. Lande- und Rollfreigabe folgen gesondert.", "Blinken in der Luft → zurückkommen, Freigabe folgt."],
    192: ["Rotes Blinken vom Turm untersagt dem fliegenden Luftfahrzeug die Landung, weil der Flugplatz unbenutzbar ist. Anders als rotes Dauerlicht bedeutet es nicht, die Platzrunde einfach fortzusetzen."],
    193: ["Weißes Blinken vom Turm bezeichnet für ein fliegendes Luftfahrzeug das Ziel: auf diesem Flugplatz landen und anschließend zum Vorfeld rollen. Die Lande- und Rollfreigaben folgen gesondert."],
    194: ["Ein roter Feuerwerkskörper an ein fliegendes Luftfahrzeug bedeutet, vorerst nicht zu landen. Das gilt auch dann, wenn der Turm die Landung vorher freigegeben hat."],
    195: ["Für ein Luftfahrzeug am Boden ist grünes Dauerlicht vom Turm die Startfreigabe. Grünes Blinken erlaubt am Boden nur das Rollen.", "Dauergrün am Boden → Start. Blinkgrün am Boden → Rollen."],
    196: ["Rotes Dauerlicht vom Turm verlangt von einem Luftfahrzeug am Boden anzuhalten. Rotes Blinken verlangt dagegen, die benutzte Landefläche freizumachen."],
    197: ["Grünes Blinken vom Turm erlaubt einem Luftfahrzeug am Boden das Rollen, nicht den Start.", "In der Antwort ist „Rollen“ entscheidend, nicht „Start“."],
    198: ["Wird ein Luftfahrzeug am Boden vom Turm rot angeblinkt, soll es von der gerade benutzten Landefläche herunterrollen. Bloßes Anhalten würde die Fläche nicht freimachen."],
    199: ["Weißes Blinken vom Turm schickt ein Luftfahrzeug am Boden zu seinem Ausgangspunkt auf dem Flugplatz zurück."],
    200: ["Zum Flugplatzverkehr zählt der gesamte Verkehr auf dem Rollfeld ebenso wie der Luftverkehr in Flugplatznähe. Dazu gehört auch, wer gerade in die Platzrunde einfliegt oder sie verlässt."],
    201: ["Im Gegenanflug geht es parallel zur Piste entgegen der Landerichtung: Zu rund 160° gehört als Gegenkurs 340°. In der üblichen Linksplatzrunde liegt der Flugplatz dabei links.", "Gegenanflug: Landekurs plus 180°."],
    202: ["Die Standardplatzrunde wird mit Linkskurven geflogen. Eine abweichend festgelegte Platzrunde oder eine andere Anweisung geht vor."],
    203: ["Auch beim Landeanflug und nach dem Start sind Richtungsänderungen in Flugplatznähe grundsätzlich Linkskurven. Abweichende Anweisungen oder Kennzeichnungen sind zu beachten."],
    204: ["Auf Vorfeld und Abstellflächen gelten die Signale und Zeichen des Flugplatzunternehmers, etwa beim Einweisen in eine Parkposition. Das ist vom Kontrollverfahren auf dem Rollfeld zu unterscheiden."],
    205: ["Hier fehlt vor dem CTR-Einflug der Funkkontakt. Der Katalog verlangt grundsätzlich eine Landung außerhalb der CTR und nennt eine Ausnahme aus flugbetrieblichen Gründen. Anders in Frage 206: Dort war die Freigabe schon bestätigt."],
    206: ["Einflugfreigabe und Landeanweisungen wurden bereits empfangen und bestätigt. Deshalb ist in diesem Katalogfall die erteilte Freigabe für die Fortsetzung maßgeblich; eine Einflugfreigabe allein ist keine Landefreigabe.", "„Erhalten und bestätigt“ ist hier entscheidend."],
    207: ["Flugsicht ist die Sichtweite nach vorn aus dem Cockpit während des Fluges. Weder die Bodensicht am Flugplatz noch der Blick schräg nach unten ist damit gemeint."],
    208: ["Bei regulärem VFR in einer Kontrollzone der Klasse D sind seitlich mindestens 1.500 m Abstand von Wolken einzuhalten. Die 300 m beziehen sich auf den vertikalen Abstand.", "Horizontale Frage: 1500 Meter, nicht Fuß."],
    209: ["Im Katalogfall unter FL 100 brauchst du gleichzeitig mindestens 5 km Flugsicht, 1500 m seitlich und 300 m (1000 ft) senkrecht Abstand zu Wolken.", "5 – 1500 – 300: km Flugsicht, m seitlich, m senkrecht."],
    210: ["Für den im Katalog abgefragten Fall in niedriger Klasse G bei Tag und bis 140 kt IAS gelten: 1500 m Flugsicht, Erdsicht und frei von Wolken. Die Höhengrenze ist der höhere Wert aus 3000 ft AMSL und 1000 ft AGL."],
    211: ["In diesem niedrigen Bereich von G gibt es keinen zahlenmäßig festgelegten Wolkenabstand. Wolkenfrei bleiben und Erdsicht halten musst du trotzdem."],
    212: ["Sonder-VFR ist ein Verfahren innerhalb einer Kontrollzone und setzt eine ATC-Freigabe voraus. Ein Luftraum D außerhalb einer CTR reicht dafür nicht.", "Bei Sonder-VFR ist „CTR“ entscheidend, nicht nur der Buchstabe D."],
    213: ["Die abgefragte deutsche VFR-Regel verwendet Standarddruck oberhalb des höheren Werts aus 5000 ft AMSL und 2000 ft AGL. Über hohem Gelände kann die Umstellung daher später erfolgen.", "Höherer der zwei Schwellenwerte, nicht der niedrigere."],
    214: ["Oberhalb der abgefragten Umschalthöhe stellst du 1013,2 hPa ein. Damit liest du Druckhöhe für Flugflächen ab, nicht die QNH-Höhe."],
    215: ["Bis zur abgefragten Umschalthöhe gilt das QNH des kontrollierten Flugplatzes, der der Flugstrecke am nächsten liegt. Damit beziehst du die Höhenanzeige auf den Meeresspiegel statt auf den Flugplatz."],
    216: ["Der missweisende Kurs über Grund bestimmt den Halbkreis. Den um Wind korrigierten Steuerkurs der Flugzeugnase verwendest du dafür nicht.", "Über Grund = Flugweg; Steuerkurs = Richtung der Nase."],
    217: ["135° liegt im Sektor 000° bis 179°: Zu den ungeraden Tausendern kommen für VFR 500 ft hinzu, hier also FL 55, 75 und 95.", "135° liegt im Osthalbkreis: ungerade Tausender plus 500 ft."],
    218: ["Bremen, Langen und München bezeichnen die drei deutschen FIR im unteren Luftraum. Die Rhein UIR gehört dagegen zum oberen Luftraum.", "Bremen – Langen – München: Nord, Mitte, Süd."],
    219: ["Gefragt sind 1000 ft AGL, also über Grund statt über Meereshöhe. Die Obergrenze einer konkreten RMZ steht in der Luftfahrtveröffentlichung."],
    220: ["Das Katalogbeispiel reicht von der Erdoberfläche bis 1000 ft AGL. Vor dem Flug prüfst du die veröffentlichten vertikalen Grenzen der konkreten RMZ."],
    221: ["Deutsche Kontrollzonen sind als Klasse D ausgewiesen. Die Kennzeichnung D (CTR) unterscheidet sie von Klasse D außerhalb einer Kontrollzone.", "D (CTR) und D ohne CTR auseinanderhalten."],
    222: ["HX heißt nicht automatisch inaktiv. Vor dem Durchflug ohne Freigabe kommt es im Katalogfall auf die Bestätigung der Nichtwirksamkeit durch eine zuständige Stelle an, nicht allein auf den Karteneintrag."],
    223: ["Im hier abgefragten deutschen Luftraumsystem sind C, D und E kontrolliert. Dass VFR in E grundsätzlich keine Einflugfreigabe benötigt, macht E nicht unkontrolliert.", "„Kontrolliert“ bedeutet nicht in jeder Klasse „VFR-Freigabe nötig“."],
    224: ["Wo keine andere Klasse festgelegt ist, beginnt E nach dem Katalog gewöhnlich bei 2500 ft AGL, örtlich schon bei 1700 oder 1000 ft AGL, und reicht grundsätzlich bis FL 100. Für den Flug gelten die veröffentlichten Grenzen."],
    225: ["ED-R kennzeichnet ein Gebiet mit Flugbeschränkungen. Ob ein Durchflug möglich ist, richtet sich nach den veröffentlichten Bedingungen und Aktivierungszeiten.", "R wie Restricted."],
    226: ["ED-D warnt vor Tätigkeiten, die den Flug gefährden können. Die Kennzeichnung bedeutet für sich genommen kein Flugverbot.", "D wie Danger."],
    227: ["Die Katalogfrage knüpft die UKW-Sende- und Empfangsausrüstung an den VFR-Überlandflug, nicht an eine Landung auf einem kontrollierten Platz. Für den konkreten Flug prüfst du die anwendbaren Ausrüstungsvorschriften."],
    228: ["Eine geschlossene Wolkendecke unter dem Flugzeug schließt VFR nicht grundsätzlich aus. Der Katalog verlangt dafür unter anderem UKW-Sprechfunk plus VOR-Empfänger oder ADF; für die Praxis gelten die aktuellen Ausrüstungs- und Sichtflugregeln."],
    229: ["Für diese Frage zählt Klasse C und Klasse D außerhalb einer Kontrollzone. Daraus folgt nicht, dass es in einer konkreten CTR nie eine gesonderte Transponderpflicht gibt."],
    230: ["Im beschriebenen VFR-Fall ist ohne abweichende Zuweisung A/C 7000 vorgesehen. Die genannte Höhenschwelle ist der höhere Wert aus 5000 ft AMSL und 3500 ft AGL."],
    231: ["Beim Übergang von FL 85 auf 3500 ft AMSL stellst du QNH ein. Der Bezugswechsel am Höhenmesser ist kein Grund, den Transpondercode 7000 zu ändern oder den Transponder auf Standby zu stellen.", "Höhenbezug wechselt, Transpondercode bleibt."],
    232: ["In einer TMZ genügt ein Transponder ohne automatische Höhenübermittlung nicht. Sende den für die Zone veröffentlichten oder den von der Flugsicherung zugewiesenen Code ohne weitere Aufforderung."],
    233: ["Bei der Eigenpeilung wertest du die Signale mit der Empfangsanlage an Bord aus. Bei der Fremdpeilung misst dagegen eine externe Stelle die Richtung zum Flugzeug.", "Eigen = Messung an Bord. Fremd = Messung durch eine andere Stelle."],
    234: ["Die UKW-Peilstelle (VDF) ermittelt die Einfallsrichtung der Aussendung des Luftfahrzeugs. Die Messung erfolgt am Boden und ist deshalb eine Fremdpeilung."],
    235: ["Ein VOR identifizierst du üblicherweise anhand einer aus drei Buchstaben gemorsten Kennung. Vergleiche sie mit der veröffentlichten Kennung, bevor du die Anzeige nutzt."],
    236: ["Beim Abflug von der Station auf dem gewählten Radial zeigt das Gerät FROM. Bei passender Kursorientierung zeigt der CDI die Richtung zur Sollkurslinie an; FROM allein verrät nicht den Steuerkurs."],
    237: ["VOR-Signale breiten sich annähernd geradlinig aus. Mit größerer Flughöhe reicht die Funk-Sichtlinie meist weiter; Gelände kann sie abschatten."],
    238: ["Mit dem OBS wählst du den Kurs, auf den sich die CDI-Anzeige bezieht. TO oder FROM ergibt sich aus der Position relativ zur Station und zum gewählten Kurs."],
    239: ["Ein VOR-Radial ist eine Richtung von der Station weg, gemessen gegen deren missweisenden Nordbezug. Die Ausrichtung der Flugzeugnase spielt dafür keine Rolle.", "Radial wie ein Strahl: Ursprung ist die Station."],
    240: ["Das VOR liegt im UKW-Navigationsband von 108 bis 117,975 MHz; im unteren Teil liegen auch ILS-Localizer-Kanäle. Der Sprechfunk nutzt das darüberliegende Band."],
    241: ["Bei unveränderter Kurswahl entlang der Sollkurslinie wechselt TO beim Stationsüberflug zu FROM. Eine bloße Änderung des Steuerkurses löst den Wechsel nicht aus.", "Die Position ändert das Flag, nicht die Drehung der Nase."],
    242: ["Bei 320° TO ist 320° der Kurs zur Station und 140° das Gegenradial. Im dargestellten Anflug zeigt die Nadel nach links zur Sollkurslinie: Das Flugzeug liegt rechts davon."],
    243: ["Zentriere den CDI mit dem OBS und wähle die Lösung mit TO. Der abgelesene Kurs führt direkt zur Station; bei Seitenwind kann der nötige Steuerkurs davon abweichen.", "Nadel mittig UND TO."],
    244: ["Auf der üblichen VOR-CDI-Skala entspricht ein Punkt 2° Winkelablage. Derselbe Ausschlag steht mit wachsender Stationsentfernung für einen größeren seitlichen Abstand."],
    245: ["Bei TRENT liegt 108,45 MHz auf einem VOR-Kanal; TRT ist die Stationskennung. Nicht jede Frequenz im Bereich 108 bis 112 MHz ist ein VOR-Kanal."],
    246: ["Nahe dem erwarteten Überflug ist die OFF-Flagge ein Hinweis auf den Bereich direkt über der Station, in dem die Anzeige kurz unzuverlässig werden kann. Bleibt die Flagge danach sichtbar, ist die Anzeige nicht nutzbar."],
    247: ["Ein VOR-Radial verläuft missweisend von der Station nach außen und entspricht damit vom Richtungsprinzip dem QDR. Das QDM weist in Gegenrichtung zur Station.", "Radial = von der Station, daher QDR."],
    248: ["Ein NDB identifizierst du in der Regel über zwei oder drei gemorste Buchstaben. Gleiche sie mit der veröffentlichten Kennung ab."],
    249: ["Der Katalog nennt je nach NDB eine festgelegte Betriebsentfernung von 15 bis 100 NM. Maßgeblich ist der veröffentlichte Wert der einzelnen Station, nicht die bloße Hörbarkeit."],
    250: ["NDB senden auf Lang- oder Mittelwelle. Ein VOR nutzt dagegen Ultrakurzwelle."],
    251: ["Der Funkkompass (ADF) empfängt das NDB-Signal und ermittelt dessen Einfallsrichtung. Das NDB selbst sendet ungerichtet.", "NDB sendet, ADF empfängt."],
    252: ["Beim RBI ist die Flugzeugnase der Nullpunkt. Die Anzeige gibt die relative Peilung zur Station an, nicht deren Peilung gegen Nord.", "Null oben am RBI = Flugzeugnase, nicht Nord."],
    253: ["Die Bezugspeilung wird im Uhrzeigersinn von der Nase aus gemessen. Zum missweisenden Steuerkurs 155° addiert ergibt 025° hier das QDM 180°."],
    254: ["Zum Nutzen einer UKW-Peilstelle genügt bordseitig das UKW-Sprechfunkgerät: Die Bodenstelle peilt deine Aussendung und meldet den Wert per Funk zurück."],
    255: ["QDR 180° bedeutet, dass das Flugzeug südlich der Peilstelle liegt. Die Station liegt also nördlich, bei Steuerkurs 090° links von der Flugzeugnase.", "Erst „von der Station“ zeichnen, dann links/rechts aus Pilotensicht bestimmen."],
    256: ["QDM 225° zeigt vom Flugzeug zur Station nach Südwesten. Die Gegenrichtung 045° zeigt von der Station zum Flugzeug, das somit nordöstlich liegt.", "QDM zeigt hin; für den Standort die Gegenrichtung bilden."],
    257: ["Sekundärradar fragt den Transponder ab, statt nur ein Echo auszuwerten. Die Antwort hilft bei der Identifizierung und liefert je nach Modus weitere Daten, etwa die Druckhöhe."],
    258: ["Aus der Radarposition kann die Flugverkehrskontrolle dem Piloten seinen Standort nennen. Die wahre Eigengeschwindigkeit ergibt sich daraus nicht unmittelbar."],
    259: ["GPS steht für Global Positioning System und bezeichnet das US-amerikanische Satellitennavigationssystem. Es ist eines von mehreren GNSS.", "GPS ist ein System; GNSS ist der Oberbegriff."],
    260: ["GNSS steht für Global Navigation Satellite System. Der Begriff umfasst Systeme wie GPS und Galileo, statt nur eine einzelne Konstellation zu bezeichnen."],
    261: ["Der GPS-Empfänger bestimmt aus Satellitensignalen die Position. Daraus lassen sich etwa Kurs und Geschwindigkeit über Grund sowie die Entfernung zu einem gespeicherten Wegpunkt bestimmen."],
  };
  const topics = [...new Set(bank.map((q) => q.topic))];
  const base = document.currentScript.src;
  const asset = (path) => new URL(path, base).href;
  const key = 'bzf.theory.2024.v1';
  const grades = ['','Nochmal','Schwer','Gut','Leicht'];
  const modes = { new: 'Neue Frage', review: 'Fällige Wiederholung', retry: 'Kurzzeit-Wiederholung', focus: 'Gezielte Übung' };
  const letters = 'ABCD';
  const POOL_PAGE_SIZE = 20;
  const navIcon = (path) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
  const homeIcon = navIcon('M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10');
  const backIcon = navIcon('M19 12H5m7 7-7-7 7-7');
  const pdfIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 2.5h9l5 5v14H5zM14 2.5v5h5"/><text x="12" y="16.5" text-anchor="middle" fill="currentColor" stroke="none" font-family="Arial,sans-serif" font-size="6.5" font-weight="700">PDF</text></svg>';
  const iconButton = (action, label, icon) => btn(action, icon, 'quiet theory-nav-icon', `aria-label="${label}" title="${label}"`);
  const contrasts = [
    { title: 'QNH ↔ QFE', ids: [25, 26, 27, 28], cue: 'Was zeigt der Höhenmesser am Flugplatz mit QNH? Was zeigt er am QFE-Bezugspunkt?', rule: 'QNH: Flugplatzhöhe über dem Meeresspiegel. QFE: am zugehörigen Bezugspunkt null.' },
    { title: 'QDM ↔ QDR', ids: [29, 30, 31, 32, 247, 253, 255, 256], cue: 'Welcher Begriff bedeutet „zur Station“, welcher „von der Station“?', rule: 'QDM: missweisender Kurs zur Station. QDR: missweisende Peilung von der Station.' },
    { title: 'VERSTANDEN ↔ WILCO', ids: [68, 74], cue: 'Bei welcher Sprechgruppe sagst du zusätzlich zu, entsprechend zu handeln?', rule: 'VERSTANDEN bestätigt den vollständigen Empfang. WILCO heißt: verstanden, ich werde entsprechend handeln.' },
    { title: 'Allgemeiner Anruf ↔ Mehrfachanruf', ids: [13, 84, 85, 86, 87], cue: 'Wer wird gerufen und wer bestätigt in welcher Reihenfolge?', rule: 'Allgemein: an alle Hörbereiten, keine Bestätigung. Mehrfach: bestimmte Rufzeichen; Antworten in der genannten Reihenfolge.' },
    { title: 'Pflichtmeldepunkt ↔ Bedarfsmeldepunkt', ids: [117, 118], cue: 'Was bedeuten das ausgefüllte und das nur umrandete Dreieck?', rule: 'Ausgefüllt: Pflichtmeldepunkt. Nur umrandet: Meldepunkt auf Anforderung.' },
    { title: 'SCATTERED ↔ BROKEN', ids: [122, 123, 124, 125, 126, 127], cue: 'Ordne 1–2, 3–4, 5–7 und 8 Achtel den vier Begriffen zu.', rule: '1–2 FEW · 3–4 SCATTERED · 5–7 BROKEN · 8 OVERCAST.' },
    { title: 'MAYDAY ↔ PAN PAN', ids: [137, 139, 140, 141, 142], cue: 'Wann ist sofortige Hilfe nötig? Welches Signal gehört dann zur Meldung?', rule: 'MAYDAY: schwere und/oder unmittelbare Gefahr, sofortige Hilfe erforderlich. PAN PAN: Dringlichkeitsmeldung.' },
    { title: '7700 ↔ 7600', ids: [143, 144, 148, 149], cue: 'Welcher Code steht für Notlage, welcher für Funkausfall?', rule: '7700: Notlage. 7600: Funkausfall.' },
    { title: 'Grün: Dauerlicht ↔ Blinklicht', ids: [189, 191, 195, 197], cue: 'Unterscheide zuerst: im Flug oder am Boden? Dann: Dauerlicht oder Blinklicht?', rule: 'Im Flug: grün dauerhaft = Landung frei; grün blinkend = zur Landung zurückkehren. Am Boden: grün dauerhaft = Start frei; grün blinkend = Rollerlaubnis.' },
  ];
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const dateText = (day) => new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${C.iso(day)}T00:00:00Z`));
  const formatTime = (ms) => {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  };
  const btn = (action, label, css = '', attrs = '') => `<button type="button" class="${css}" data-action="${action}" ${attrs}>${label}</button>`;
  let inMemory = null;
  function load() {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return { state: inMemory || C.empty(), error: '' };
      const s = JSON.parse(raw);
      if (s?.v !== 1 || !s.cards || !s.settings || !s.practice || !Array.isArray(s.practice.pending)
          || !Array.isArray(s.practice.focusSeen) || !Array.isArray(s.results)) throw new Error('Lernstand');
      s.settings = C.settingsOf(s.settings);
      s.notes ||= {};
      s.marked ||= {};
      if (s.draft && !byId.has(s.draft.id)) s.draft = null;
      if (s.draft?.stage === 'options' && Number.isInteger(s.draft.selected)
          && s.draft.order?.includes(s.draft.selected) && s.draft.selected !== s.draft.eliminated) s.draft.stage = 'feedback';
      if (s.exam && (!Array.isArray(s.exam.items) || !s.exam.items.length
          || s.exam.items.some((i) => !byId.has(i.id)) || !Number.isFinite(s.exam.deadline))) s.exam = null;
      return { state: s, error: '' };
    } catch {
      return { state: inMemory || C.empty(), error: 'Der lokale Lernstand konnte nicht geladen werden.' };
    }
  }
  function figure(q) {
    return q.image ? `<figure><img src="${escape(asset(q.image))}" alt="${escape(q.alt)}" width="92" height="86"></figure>` : '';
  }
  const pdfUrl = (page) => escape(asset('fragenkatalog-bundesnetzagentur-2024.pdf' + (page ? `#page=${page}` : '')));
  function source(page) {
    return `<a href="${pdfUrl(page)}" target="_blank" rel="noopener">${page ? `Original-PDF · Seite ${page}` : 'Amtlicher Fragenkatalog (PDF)'}</a>`;
  }
  function poolPdfButton() {
    return `<a class="theory-nav-icon theory-pdf-button" href="${pdfUrl()}" target="_blank" rel="noopener" aria-label="Amtlicher Fragenkatalog (PDF, öffnet in einem neuen Tab)" title="Amtlicher Fragenkatalog (PDF)">${pdfIcon}</a>`;
  }
  function stats(s) {
    const p = C.plan(s, bank, s.practice.day);
    return { p, known: bank.length - p.unseen.length,
      solid: bank.filter((q) => s.cards[q.id]?.grade >= 3 && s.cards[q.id].interval >= 3 && s.cards[q.id].due > s.practice.day && !C.isWeak(s, q.id)).length,
      weak: bank.filter((q) => C.isWeak(s, q.id)).length };
  }

  class TheoryTrainer extends HTMLElement {
    constructor() {
      super();
      const shadow = this.attachShadow({ mode: 'open' });
      const skin = document.createElement('link');
      skin.rel = 'stylesheet';
      skin.href = asset('theory.css');
      this.root = document.createElement('div');
      this.root.className = 'trainer';
      this.toastNode = document.createElement('div');
      this.toastNode.className = 'theory-toast';
      this.toastNode.setAttribute('role', 'status');
      this.toastNode.setAttribute('aria-atomic', 'true');
      shadow.append(skin, this.root, this.toastNode);
      const { state, error } = load();
      this.state = state;
      this.message = error;
      this.storageIssue = false;
      this.view = 'home';
      this.opts = {};
      this.reviewId = null;
      this.poolLimit = POOL_PAGE_SIZE;
      this.examGrid = false;
      this.resultFilter = 'practice';
      this.root.addEventListener('click', (e) => this.handleClick(e));
      this.root.addEventListener('submit', (e) => this.handleSubmit(e));
      this.root.addEventListener('change', (e) => this.handleChange(e));
      this.root.addEventListener('input', (e) => this.handleInput(e));
    }
    connectedCallback() {
      this.tick();
      this.render(this.hasAttribute('autofocus-on-mount') ? 'heading' : '');
      this.timer = setInterval(() => this.tick(), 500);
      this.onVisibility = () => { if (!document.hidden) this.tick(); };
      this.onStorage = (e) => {
        if (e.key !== key || !e.newValue) return;
        this.state = load().state;
        this.view = 'home';
        this.message = '';
        this.render('heading');
        this.notify('Lernstand aus anderem Tab übernommen.');
      };
      document.addEventListener('visibilitychange', this.onVisibility);
      window.addEventListener('storage', this.onStorage);
    }
    disconnectedCallback() {
      clearInterval(this.timer);
      clearTimeout(this.toastTimer);
      this.toastNode.textContent = '';
      document.removeEventListener('visibilitychange', this.onVisibility);
      window.removeEventListener('storage', this.onStorage);
    }
    notify(text) {
      clearTimeout(this.toastTimer);
      this.toastNode.textContent = text;
      this.toastTimer = setTimeout(() => { this.toastNode.textContent = ''; }, 2000);
    }
    save() {
      inMemory = this.state;
      try { localStorage.setItem(key, JSON.stringify(this.state)); this.storageIssue = false; }
      catch { this.storageIssue = true; }
      const warning = this.root.querySelector('[data-storage]');
      if (warning) warning.hidden = !this.storageIssue;
    }
    tick() {
      const newDay = C.rollDay(this.state, C.dateInt());
      // Merely opening the app must not overwrite another tab's state with an empty deck.
      if (this.state.exam && this.state.exam.deadline <= Date.now()) {
        const wasExam = this.view === 'exam';
        this.finishExam(wasExam);
        return;
      }
      if (newDay && this.view !== 'exam') this.render(this.view === 'learn' ? 'heading' : '');
      const timer = this.root.querySelector('[data-timer]');
      if (timer && this.state.exam) {
        const ms = this.state.exam.deadline - Date.now();
        const text = formatTime(ms);
        if (timer.textContent !== text) timer.textContent = text;
        timer.classList.toggle('urgent', ms < 300000);
      }
    }
    changeView(view) { this.message = ''; this.view = view; this.render('heading'); }
    setDraft(pick) {
      if (pick) this.state.draft = C.newDraft(pick, this.opts, this.state.practice.day);
      else this.state.draft = null;
      this.save();
    }
    advance(early = false) {
      const day = C.dateInt();
      C.rollDay(this.state, day);
      this.setDraft(C.next(this.state, bank, day, { ...this.opts, early }));
      this.render('heading');
    }
    startLearn(options, resume = false) {
      C.rollDay(this.state, C.dateInt());
      const existing = this.state.draft;
      const matched = resume || (existing && existing.mode === options.mode && existing.topic === (options.topic || ''));
      this.opts = matched && existing ? { mode: existing.mode, topic: existing.topic, extra: options.extra || existing.extra } : options;
      this.message = '';
      this.view = 'learn';
      if (matched && existing) { existing.extra = Boolean(this.opts.extra); this.render('heading'); }
      else this.advance();
    }
    finishExam(show = true) {
      if (!this.state.exam) return;
      const result = C.gradeExam(this.state.exam, byId);
      this.state.results.unshift(result);
      this.state.results = this.state.results.slice(0, 30);
      this.state.exam = null;
      this.resultIndex = 0;
      this.resultFilter = 'practice';
      this.save();
      if (show) this.changeView('result');
      else { this.render(); this.notify('Zeit für den Probelauf abgelaufen.'); }
    }
    mark(q) {
      if (this.state.marked[q.id]) delete this.state.marked[q.id];
      else this.state.marked[q.id] = true;
      this.save();
    }
    handleClick(e) {
      const target = e.target.closest('button[data-action]');
      if (!target || target.disabled) return;
      const action = target.dataset.action;
      const v = Number(target.dataset.value);
      const s = this.state;
      const d = s.draft;
      const q = d && byId.get(d.id);
      const item = s.exam?.items[s.exam.index];
      if (this.view === 'exam' && s.exam?.deadline <= Date.now()) { this.finishExam(); return; }
      switch (action) {
        case 'home': this.changeView('home'); return;
        case 'daily': this.startLearn({ mode: 'daily' }, true); return;
        case 'extra': this.startLearn({ mode: 'daily', extra: true }); return;
        case 'focus': this.startLearn({ mode: 'focus', topic: target.dataset.topic || '' }); return;
        case 'progress': case 'settings': case 'contrast': case 'exam-ready': this.changeView(action); return;
        case 'pool':
          if (this.view === 'exam') return;
          this.reviewId = null;
          this.searchValue = '';
          this.poolLimit = POOL_PAGE_SIZE;
          this.changeView('pool'); return;
        case 'pool-back': {
          if (this.view !== 'pool' || !this.reviewId) return;
          const returnId = this.reviewId;
          this.reviewId = null;
          this.render(`pool-question-${returnId}`);
          return;
        }
        case 'pool-more':
          if (this.view === 'pool' && !this.reviewId) this.showMorePool();
          return;
        case 'early': this.advance(true); return;
        case 'hint': {
          if (this.view !== 'learn' || !d || !q || d.stage === 'feedback' || d.hint) return;
          const distractors = d.order.filter((i) => i !== q.correct && i !== d.selected);
          d.stage = 'options';
          d.hint = true;
          d.eliminated = distractors[Math.floor(Math.random() * distractors.length)];
          this.save(); this.render('options-label'); return;
        }
        case 'solution':
          if (this.view !== 'learn' || !d || d.stage === 'feedback') return;
          d.selected = null; d.stage = 'feedback'; this.save(); this.render('learn-next'); return;
        case 'learn-next':
        case 'set-grade': {
          if (this.view !== 'learn' || d?.stage !== 'feedback' || !q) return;
          if (action === 'set-grade') {
            if (d.hint || d.selected !== q.correct || ![1, 2, 3, 4].includes(v)) return;
            d.uiGrade = v;
            this.save();
            this.render('learn-next');
            return;
          }
          const day = C.dateInt();
          C.rollDay(s, day);
          if (!s.draft) { this.advance(); return; }
          C.record(s, q, d, this.learnGrade(q, d), day);
          this.advance(); return;
        }
        case 'study-more':
        case 'mnemonic-toggle': {
          const panel = this.root.querySelector(action === 'study-more' ? '#study-more-panel' : '#mnemonic-panel');
          if (!panel) return;
          panel.hidden = !panel.hidden;
          target.setAttribute('aria-expanded', String(!panel.hidden));
          return;
        }
        case 'mark': {
          const marked = byId.get(v);
          if (marked) {
            this.mark(marked);
            const active = Boolean(s.marked[v]);
            target.setAttribute('aria-pressed', String(active));
            target.title = active ? 'Von Merkliste entfernen' : 'Auf Merkliste setzen';
          }
          return;
        }
        case 'start-exam':
          if (!s.exam) s.exam = C.makeExam(bank);
          this.examGrid = false;
          this.confirmFinish = false;
          this.save(); this.changeView('exam'); return;
        case 'exam-jump':
          if (s.exam?.items[v]) {
            s.exam.index = v; this.confirmFinish = false; this.save(); this.render('heading');
          }
          return;
        case 'exam-clear':
          if (item) { item.selected = null; item.guessed = false; this.save(); this.render('heading'); }
          return;
        case 'exam-end':
          if (!s.exam) return;
          if (s.exam.items.some((i) => i.selected === null)) { this.confirmFinish = true; this.render('confirm-heading'); }
          else this.finishExam();
          return;
        case 'exam-confirm': this.confirmFinish = false; this.finishExam(); return;
        case 'exam-continue': this.confirmFinish = false; this.render('heading'); return;
        case 'result':
          if (s.results[v]) { this.resultIndex = v; this.resultFilter = 'practice'; this.changeView('result'); }
          return;
        case 'result-mark': {
          const result = s.results[this.resultIndex || 0];
          if (!result) return;
          const items = result.items.filter((i) => !i.right || i.guessed);
          const count = items.filter((i) => !s.marked[i.id]).length;
          for (const i of items) s.marked[i.id] = true;
          this.save(); this.notify(`${plural(count, 'Frage ergänzt', 'Fragen ergänzt')}.`); return;
        }
        case 'show-question':
          if (byId.has(v)) {
            if (this.view !== 'pool') { this.searchValue = ''; this.poolLimit = POOL_PAGE_SIZE; }
            this.reviewId = v;
            this.changeView('pool');
          }
          return;
      }
    }
    handleSubmit(e) {
      e.preventDefault();
      if (e.target.id !== 'settings-form') return;
      const data = new FormData(e.target);
      C.setSettings(this.state, { examDate: data.get('examDate'), newLimit: Number(data.get('newLimit')), reviewLimit: Number(data.get('reviewLimit')) }, bank, C.dateInt());
      this.save();
      this.view = 'home';
      this.message = '';
      this.render('heading');
      if (!this.storageIssue) this.notify('Dein Lernplan wurde gespeichert.');
    }
    handleChange(e) {
      const t = e.target;
      const s = this.state;
      if (this.view === 'exam' && s.exam?.deadline <= Date.now()) { this.finishExam(); return; }
      if (t.name === 'answer') {
        const index = Number(t.value);
        if (this.view === 'learn' && s.draft && s.draft.stage !== 'feedback' && s.draft.order.includes(index) && index !== s.draft.eliminated) {
          s.draft.stage = 'feedback';
          s.draft.selected = index;
          this.save();
          this.render('learn-next');
        }
        if (this.view === 'exam' && s.exam?.items[s.exam.index]) {
          s.exam.items[s.exam.index].selected = index; this.refreshExamControls(); this.save();
        }
      } else if (t.id === 'guessed' && s.exam?.items[s.exam.index]) {
        s.exam.items[s.exam.index].guessed = t.checked; this.refreshExamControls(); this.save();
      } else if (t.id === 'result-filter') {
        this.resultFilter = t.value; this.render('result-filter');
      }
    }
    handleInput(e) {
      const t = e.target;
      if (t.id === 'mnemonic') {
        const id = this.view === 'pool' ? this.reviewId : this.state.draft?.id;
        if (byId.has(id)) {
          if (t.value.trim()) this.state.notes[id] = t.value.slice(0, 320);
          else delete this.state.notes[id];
          this.save();
        }
      } else if (t.id === 'pool-search') {
        this.searchValue = t.value;
        this.poolLimit = POOL_PAGE_SIZE;
        const questions = this.poolQuestions();
        this.root.querySelector('#pool-matches').innerHTML = this.poolMatches(questions);
        this.updatePoolStatus(questions.length);
      }
    }
    refreshExamControls() {
      const ex = this.state.exam;
      const current = ex.items[ex.index];
      this.root.querySelector('[data-answered]').textContent = `${ex.items.filter((i) => i.selected !== null).length} / ${ex.items.length} beantwortet`;
      this.root.querySelector('[data-action="exam-clear"]').disabled = current.selected === null;
      this.root.querySelector('#guessed').disabled = current.selected === null;
      const jump = this.root.querySelector(`[data-action="exam-jump"][data-value="${ex.index}"][aria-current]`);
      if (jump) {
        jump.classList.toggle('selected', current.selected !== null);
        jump.setAttribute('aria-label', `Frage ${ex.index + 1}, ${current.selected === null ? 'offen' : current.guessed ? 'geraten' : 'beantwortet'}`);
      }
    }
    top(title, subtitle = '', back = true, meta = '', icon = '') {
      const heading = `<h2 id="heading" tabindex="-1">${title}</h2>`;
      const overview = icon || (back ? iconButton('home', 'Zur Theorieübersicht', homeIcon) : '');
      if (meta) return `<div class="head question-head"><p class="meta">${meta}</p>${overview}${heading}</div>`;
      return `<div class="head"><div>${heading}${subtitle ? `<p class="muted lead">${subtitle}</p>` : ''}</div>${overview}</div>`;
    }
    home() {
      const s = this.state;
      const { p, known, solid, weak } = stats(s);
      const pending = s.practice.pending.length;
      let deadline = '';
      if (p.daysLeft !== null && p.daysLeft < 0) deadline = 'Prüfungstermin vorbei';
      else if (p.daysLeft === 0) deadline = 'Heute ist Prüfungstag';
      else if (p.daysLeft > 0) deadline = `Prüfung in ${plural(p.daysLeft, 'Tag', 'Tagen')}`;
      const gear = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 3h4l.7 2.5 1.5.9 2.5-.7 2 3.5-1.8 1.8v2l1.8 1.8-2 3.5-2.5-.7-1.5.9L14 21h-4l-.7-2.5-1.5-.9-2.5.7-2-3.5L5 13v-2L3.3 9.2l2-3.5 2.5.7 1.5-.9L10 3Z"/><circle cx="12" cy="12" r="3"/></svg>';
      const nextDate = bank.reduce((min, q) => {
        const c = s.cards[q.id]; return c && c.due > s.practice.day ? Math.min(c.due, min) : min;
      }, Infinity);
      return `<div class="head theory-home-head"><h2 id="heading" tabindex="-1">Theorie lernen</h2>
        <div class="theory-head-tools">${deadline ? `<span class="muted theory-deadline">${deadline}</span>` : ''}${btn('settings', gear, 'quiet theory-gear', 'aria-label="Einstellungen" title="Einstellungen"')}</div></div>
        <div class="stats" aria-label="Lernstand">
          <div><strong>${known}<small> / ${bank.length}</small></strong><span>Bearbeitet</span></div>
          <div><strong>${p.due.length}</strong><span>Heute fällig</span></div>
          <div><strong>${solid}</strong><span>Aktuell sicher</span></div>
          <div><strong>${weak}</strong><span>Zur Vertiefung</span></div>
        </div>
        <section class="panel plan"><div class="theory-plan-head"><h3>Dein Tagesplan</h3>${p.canNew ? `<span class="muted">Bis zu ${plural(p.canNew, 'neue Frage', 'neue Fragen')} heute</span>` : ''}</div>
          <p>${s.practice.newDone} neu gelernt · ${s.practice.reviewDone} wiederholt${pending ? ` · ${pending} im Kurzpuffer` : ''}</p>
          ${!p.canNew && !p.due.length && Number.isFinite(nextDate) ? `<p class="muted">Nächste Wiederholung: ${dateText(nextDate)}</p>` : ''}
          <div class="actions">${btn('daily', s.draft ? 'Lernfrage fortsetzen' : 'Tagestraining starten', 'primary')}${p.due.length || p.unseen.length ? btn('extra', 'Extrarunde', 'quiet') : ''}</div>
        </section>
        <div class="tiles">
          <section class="panel"><h3>Wackelkandidaten</h3><div class="actions theory-weak-actions">${btn('focus', 'Merkliste üben', 'quiet', weak || pending ? '' : 'disabled')}${btn('contrast', 'Verwechslungs<wbr>paare', 'quiet', 'aria-label="Verwechslungspaare"')}</div></section>
          <section class="panel"><h3>Prüfungssimulation</h3><p class="muted">${C.EXAM_SIZE} Fragen · 60 Minuten</p><div class="actions">${btn('exam-ready', s.exam ? 'Simulation fortsetzen' : 'Simulation öffnen', 'quiet')}${s.results.length ? btn('result', 'Letztes Ergebnis', 'quiet', 'data-value="0"') : ''}</div></section>
        </div>
        <div class="actions secondary">${btn('progress', 'Fortschritt nach Thema', 'quiet')}${btn('pool', 'Fragenkatalog durchsuchen', 'quiet')}</div>`;
    }
    learn() {
      const s = this.state, d = s.draft;
      if (!d) return this.emptyLearn();
      const q = byId.get(d.id);
      const retry = s.practice.pending.find((r) => r.id === d.id);
      const meta = `${modes[d.kind]} · Frage ${q.id} · ${escape(q.topic)}${retry && retry.after.length < retry.gap ? ' · vorgezogen' : ''}`;
      return `${this.top(escape(q.stem), '', true, meta)}${figure(q)}${d.stage === 'feedback'
        ? this.feedback(q, d)
        : `${this.options(q, d)}<div class="actions learn-actions">
          <div class="learn-tools">${!d.hint ? btn('hint', 'Tipp nutzen', 'quiet') : ''}${btn('solution', 'Lösung ohne Auswahl', 'quiet')}</div></div>`}`;
    }
    options(q, item, resolved = false) {
      const learn = this.view === 'learn';
      return `<fieldset class="answers${resolved ? ' resolved' : ''}" ${learn && !resolved ? 'id="options-label" tabindex="-1"' : ''} ${resolved ? 'disabled' : ''}><legend class="sr-only">${resolved ? 'Antwortmöglichkeiten mit Lösung' : 'Eine Antwort auswählen'}</legend>
        ${item.order.map((i, j) => {
          const eliminated = item.eliminated === i;
          const right = resolved && i === q.correct;
          const wrongChoice = resolved && i === item.selected && !right;
          const status = right || wrongChoice ? `<span class="sr-only">${right ? ' – richtige Antwort' : ' – deine Antwort ist falsch'}</span>`
            : eliminated && !resolved ? '<span class="option-status">gestrichen</span>' : '';
          return `<label class="answer${eliminated && !resolved ? ' eliminated' : ''}${right ? ' right-answer' : wrongChoice ? ' wrong-answer' : ''}">
            <input type="radio" name="answer" value="${i}" ${item.selected === i ? 'checked' : ''} ${eliminated ? 'disabled' : ''}>
            <span class="letter" aria-hidden="true">${letters[j]}</span><span class="answer-copy">${escape(q.answers[i])}${status}</span></label>`;
        }).join('')}</fieldset>`;
    }
    learnGrade(q, d) {
      if (d.hint || d.selected !== q.correct) return 1;
      return [1, 2, 3, 4].includes(d.uiGrade) ? d.uiGrade : 3;
    }
    feedback(q, d) {
      const locked = d.selected !== q.correct || d.hint;
      const grade = this.learnGrade(q, d);
      const status = d.selected === null ? 'Lösung angezeigt' : d.selected !== q.correct ? 'Antwort falsch'
        : d.hint ? 'Antwort richtig mit Tipp' : 'Antwort richtig';
      return `${this.options(q, d, true)}
        <div class="actions learn-feedback-actions">${btn('learn-next', 'Weiter', 'primary', `id="learn-next" aria-describedby="answer-status"`)}
          <span id="answer-status" class="sr-only">${status}</span>
          ${!locked ? `<details class="theory-self-grade"><summary>Bewertung: ${grades[grade]}</summary>
            <div class="grades" role="group" aria-label="Antwort bewerten">${grades.slice(1).map((label, i) => btn('set-grade', label, 'quiet', `data-value="${i + 1}" aria-pressed="${grade === i + 1}"`)).join('')}</div></details>` : ''}
        </div>${this.studyNote(q)}`;
    }
    studyExplanation(q, id = '') {
      const [reason, cue] = studyNotes2024[q.id];
      return `<div class="study-explanation"${id ? ` id="${id}"` : ''}>
        <p>${escape(reason)}</p>${cue ? `<p class="study-cue">Merkhilfe: ${escape(cue)}</p>` : ''}</div>`;
    }
    studyNote(q) {
      const s = this.state;
      const marked = Boolean(s.marked[q.id]);
      const pair = contrasts.find((p) => p.ids.includes(q.id));
      return `<div class="study">
        <div class="study-tools">
          ${btn('mark', '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 3h12v18l-6-4-6 4z"/></svg>', 'quiet small study-bookmark', `data-value="${q.id}" aria-pressed="${marked}" aria-label="Merkliste" title="${marked ? 'Von Merkliste entfernen' : 'Auf Merkliste setzen'}"`)}
          ${btn('study-more', 'Mehr', 'quiet small', 'aria-expanded="false" aria-controls="study-more-panel"')}
          ${btn('mnemonic-toggle', 'Merksatz', 'quiet small', 'aria-expanded="false" aria-controls="mnemonic-panel"')}
        </div>
        <div id="study-more-panel" class="study-more-panel" hidden>
          ${this.studyExplanation(q)}
          ${pair ? `<div class="study-contrast"><h3>Verwechslungspaar: ${escape(pair.title)}</h3><p>${escape(pair.cue)}</p><p class="muted">${escape(pair.rule)}</p></div>` : ''}
          ${s.cards[q.id]?.leech ? '<p class="fine study-leech">Wackelkandidat</p>' : ''}
        </div>
        <div id="mnemonic-panel" class="study-memo" hidden>
          <label class="sr-only" for="mnemonic">Mein Merksatz</label>
          <textarea id="mnemonic" maxlength="320" rows="2">${escape(s.notes[q.id])}</textarea><p class="fine">${source(q.page)}</p>
        </div></div>`;
    }
    emptyLearn() {
      const s = this.state;
      const isFocus = this.opts.mode === 'focus';
      const pending = s.practice.pending.filter((r) => !isFocus || !this.opts.topic || byId.get(r.id)?.topic === this.opts.topic);
      const remaining = pending.length ? Math.min(...pending.map((r) => r.gap - r.after.length)) : 0;
      const p = C.plan(s, bank, s.practice.day);
      return `${this.top(isFocus ? 'Fokusrunde beendet' : 'Tagesrunde beendet', '', false)}
        ${!isFocus && p.due.length ? `<p>Tagesbudget erreicht · noch ${plural(p.due.length, 'fällige Frage', 'fällige Fragen')}</p>` : ''}
        ${pending.length ? `<p class="callout">${pending.length} im Kurzpuffer · noch ${plural(remaining, 'andere Frage', 'andere Fragen')} bis zur nächsten Wiederholung</p>` : ''}
        <div class="actions">${btn('home', 'Übersicht', 'primary')}${pending.length ? btn('early', 'Pufferfrage vorziehen', 'quiet') : ''}${!isFocus && !this.opts.extra && (p.due.length || p.unseen.length) ? btn('extra', 'Extrarunde starten', 'quiet') : ''}</div>`;
    }
    settings() {
      const s = this.state.settings;
      return `${this.top('Lernplan einstellen')}
        <form id="settings-form" class="form-grid">
          <label>Prüfungstermin <span class="fine">(optional)</span><input name="examDate" type="date" min="2000-01-01" max="2099-12-31" value="${escape(s.examDate)}"></label>
          <label>Neue Fragen pro Tag<input name="newLimit" type="number" min="5" max="80" required value="${s.newLimit}" aria-describedby="new-help"><span class="fine" id="new-help">Standard: 30. Je nach Prüfungstermin kann das Ziel steigen.</span></label>
          <label>Tagesbudget für neue &amp; fällige Fragen<input name="reviewLimit" type="number" min="10" max="261" required value="${s.reviewLimit}" aria-describedby="budget-help"><span class="fine" id="budget-help">Standard: 70. Kurze Nachtests zählen separat.</span></label>
          <button type="submit" class="primary">Lernplan speichern</button>
        </form>`;
    }
    progress() {
      const s = this.state;
      const when = s.practice.day;
      return `${this.top('Fortschritt nach Thema', 'Themen sind Lernhilfen, keine amtliche Einteilung.')}
        <div class="topic-list">${topics.map((t) => {
          const qs = bank.filter((q) => q.topic === t);
          const seen = qs.filter((q) => Boolean(s.cards[q.id])).length;
          const due = qs.filter((q) => s.cards[q.id]?.due <= when).length;
          const weak = qs.filter((q) => C.isWeak(s, q.id)).length;
          return `<article class="line topic"><div><strong>${escape(t)}</strong><p class="fine">${seen}/${qs.length} bearbeitet · ${due} fällig · ${weak} zur Vertiefung</p></div>
              ${btn('focus', 'Üben', 'quiet small', `data-topic="${escape(t)}" aria-label="${escape(t)} üben"`)}</article>`;
        }).join('')}</div>
        ${s.results.length ? `<h3>Letzte Probeläufe</h3><ul class="result-history">${s.results.slice(0, 10).map((r, i) => `<li class="line"><span>${dateText(r.day)}</span>${btn('result', `${r.right} / ${r.items.length} richtig ansehen`, 'quiet small', `data-value="${i}"`)}</li>`).join('')}</ul>` : ''}`;
    }
    contrast() {
      return `${this.top('Verwechslungspaare', 'Nenne zuerst den entscheidenden Unterschied. Deck danach die Erklärung auf.')}
        <div class="topic-list">${contrasts.map((p) => `<article class="panel"><h3>${escape(p.title)}</h3><p>${escape(p.cue)}</p>
          ${p.ids[0] === 117 ? `<div class="symbols">${figure(byId.get(117))}${figure(byId.get(118))}</div>` : ''}
          <details><summary>Unterschied aufdecken</summary><p>${escape(p.rule)}</p><div class="actions">${p.ids.slice(0, 4).map((id) => btn('show-question', `Frage ${id}`, 'quiet small', `data-value="${id}"`)).join('')}</div></details></article>`).join('')}</div>`;
    }
    poolQuestions() {
      const term = (this.searchValue || '').trim().toLocaleLowerCase('de-DE');
      return !term ? bank : /^#?\d{1,3}$/.test(term) ? bank.filter((q) => q.id === Number(term.replace('#', ''))) : bank.filter((q) => `${q.stem} ${q.topic} ${q.answers[q.correct]}`.toLocaleLowerCase('de-DE').includes(term));
    }
    poolRows(questions) {
      return questions.map((q) => `<li>${btn('show-question', `<strong>${q.id}</strong> ${escape(q.stem)}`, 'quiet', `data-value="${q.id}" id="pool-question-${q.id}"`)}</li>`).join('');
    }
    poolMatches(questions) {
      if (!questions.length) return '<p class="muted theory-no-results">Keine Fragen gefunden.</p>';
      return `<ul class="match-list">${this.poolRows(questions.slice(0, this.poolLimit))}</ul>
        ${questions.length > this.poolLimit ? `<div class="actions theory-pool-more">${btn('pool-more', 'Mehr anzeigen', 'quiet', 'aria-controls="pool-matches"')}</div>` : ''}`;
    }
    updatePoolStatus(total) {
      this.root.querySelector('#pool-status').textContent = total ? `${Math.min(total, this.poolLimit)} von ${total} passenden Fragen angezeigt.` : 'Keine Fragen gefunden.';
    }
    showMorePool() {
      const list = this.root.querySelector('.match-list');
      if (!list) return;
      const questions = this.poolQuestions();
      const start = this.poolLimit;
      const batch = questions.slice(start, start + POOL_PAGE_SIZE);
      if (!batch.length) return;
      this.poolLimit = start + batch.length;
      list.insertAdjacentHTML('beforeend', this.poolRows(batch));
      this.updatePoolStatus(questions.length);
      this.root.querySelector(`#pool-question-${batch[0].id}`)?.focus();
      if (this.poolLimit >= questions.length) this.root.querySelector('.theory-pool-more')?.remove();
    }
    pool() {
      if (this.reviewId) {
        const q = byId.get(this.reviewId);
        return `${this.top(escape(q.stem), '', false, `Frage ${q.id} · ${escape(q.topic)}`, iconButton('pool-back', 'Zurück zum Fragenkatalog', backIcon))}${figure(q)}
          <details class="panel"><summary>Amtliche Lösung anzeigen</summary><p><strong>${escape(q.answers[q.correct])}</strong></p></details>
          ${this.studyNote(q)}`;
      }
      return `<div class="head theory-pool-head">
          <div class="theory-pool-title"><h2 id="heading" tabindex="-1">Fragenkatalog durchsuchen</h2><span class="theory-pool-count">${bank.length} Fragen</span></div>
          <div class="theory-pool-tools">${iconButton('home', 'Zurück zur Theorieübersicht', backIcon)}${poolPdfButton()}</div>
        </div>
        <label for="pool-search">Nummer oder Suchbegriff</label><input type="search" id="pool-search" placeholder="z. B. 117 oder QNH" value="${escape(this.searchValue)}" aria-controls="pool-matches">
        <span class="sr-only" id="pool-status" role="status" aria-atomic="true"></span>
        <div id="pool-matches">${this.poolMatches(this.poolQuestions())}</div>`;
    }
    examReady() {
      return `${this.top('Prüfungssimulation')}
        <div class="panel plan"><ul><li>${C.EXAM_SIZE} Fragen · 60 Minuten · Bestehensgrenze: ${C.PASS} richtige Antworten</li><li>Beim Verlassen läuft die Zeit weiter.</li></ul>
        ${this.state.exam ? `<p class="callout">Es läuft bereits eine Simulation. Restzeit: <span data-timer>${formatTime(this.state.exam.deadline - Date.now())}</span> Min.</p>` : ''}
        ${btn('start-exam', this.state.exam ? 'Simulation fortsetzen' : 'Simulation starten', 'primary')}</div>`;
    }
    exam() {
      const ex = this.state.exam;
      if (!ex) return this.examReady();
      const item = ex.items[ex.index], q = byId.get(item.id);
      const open = ex.items.filter((i) => i.selected === null).length;
      return `${this.top(escape(q.stem))}
        <div class="line exam-meta"><p class="meta">Simulation · ${ex.index + 1} / ${ex.items.length}</p><span class="timer" data-timer role="timer" aria-label="Verbleibende Zeit">${formatTime(ex.deadline - Date.now())}</span></div>
        <p class="fine" data-answered>${ex.items.length - open} / ${ex.items.length} beantwortet</p>
        ${figure(q)}${this.options(q, item)}
        <div class="line answer-tools"><label class="check"><input id="guessed" type="checkbox" ${item.guessed ? 'checked' : ''} ${item.selected === null ? 'disabled' : ''}> Geraten / unsicher</label>${btn('exam-clear', 'Auswahl löschen', 'quiet small', item.selected === null ? 'disabled' : '')}</div>
        <div class="actions">${btn('exam-jump', 'Vorherige', 'quiet', `data-value="${ex.index - 1}" ${ex.index === 0 ? 'disabled' : ''}`)}
          ${ex.index < ex.items.length - 1 ? btn('exam-jump', 'Nächste Frage', 'primary', `data-value="${ex.index + 1}"`) : ''}${btn('exam-end', 'Abgeben', 'quiet')}</div>
        ${this.confirmFinish ? `<div class="callout" role="group" aria-labelledby="confirm-heading"><p id="confirm-heading" tabindex="-1">${plural(open, 'Frage ist', 'Fragen sind')} noch offen. Offene Fragen zählen als falsch.</p><div class="actions">${btn('exam-confirm', 'Jetzt abgeben', 'primary')}${btn('exam-continue', 'Weiter bearbeiten', 'quiet')}</div></div>` : ''}
        <details data-jump ${this.examGrid ? 'open' : ''}><summary>Zu einer Frage springen</summary><div class="jump-grid">${ex.items.map((it, i) => btn('exam-jump', i + 1, it.selected === null ? '' : 'selected', `data-value="${i}" ${i === ex.index ? 'aria-current="step"' : ''} aria-label="Frage ${i + 1}, ${it.selected === null ? 'offen' : it.guessed ? 'geraten' : 'beantwortet'}"`)).join('')}</div></details>`;
    }
    result() {
      const r = this.state.results[this.resultIndex || 0];
      if (!r) return this.home();
      const guessed = r.items.filter((i) => i.guessed).length;
      const practice = r.items.filter((i) => !i.right || i.guessed);
      const blanks = r.items.filter((i) => i.selected === null).length;
      const displayed = this.resultFilter === 'all' ? r.items : practice;
      return `${this.top('Auswertung', `${dateText(r.day)} · ${r.timedOut ? 'Zeit abgelaufen' : 'Abgegeben'} nach ${formatTime(r.finished - r.start)} Min.`)}
        <div class="verdict ${r.right >= C.PASS ? 'ok' : 'attention'}"><h3>${r.right} / ${r.items.length} richtig · ${r.right >= C.PASS ? 'Bestehensgrenze erreicht' : 'Unter der Bestehensgrenze'}</h3>
          <p>${r.items.length - r.right - blanks} falsch beantwortet · ${blanks} offen · ${guessed} als geraten markiert</p><p>${r.right >= C.TARGET ? 'Persönliches Ziel von 90 erreicht.' : 'Persönliches Ziel: mindestens 90 richtige Antworten.'}</p></div>
        <div class="actions">${btn('result-mark', 'Fehler, offene und geratene Fragen merken', 'primary', practice.length ? '' : 'disabled')}</div>
        <label for="result-filter">Antworten anzeigen</label><select id="result-filter"><option value="practice" ${this.resultFilter === 'practice' ? 'selected' : ''}>Nur Fehler, offene und geratene Fragen</option><option value="all" ${this.resultFilter === 'all' ? 'selected' : ''}>Alle Antworten</option></select>
        ${!displayed.length ? '<p>Keine Fragen zum Nacharbeiten in diesem Probelauf.</p>' : ''}
        <div class="topic-list">${displayed.map((it) => {
          const q = byId.get(it.id);
          const label = it.selected === null ? 'Offen' : it.right ? 'Richtig' : 'Falsch';
          return `<details class="result-item"><summary><strong>${label}${it.guessed ? ' · geraten' : ''}</strong> · Frage ${q.id}: ${escape(q.stem)}</summary>
            ${figure(q)}<p>Deine Auswahl: ${it.selected === null ? 'keine' : escape(q.answers[it.selected])}</p><p><strong>Lösung:</strong> ${escape(q.answers[q.correct])}</p>${this.studyExplanation(q)}<p class="fine">${escape(q.topic)} · ${source(q.page)}</p></details>`;
        }).join('')}</div>`;
    }
    render(focus) {
      const previousGrid = this.root.querySelector('[data-jump]');
      if (previousGrid && this.view === 'exam') this.examGrid = previousGrid.open;
      const views = { home: 'home', learn: 'learn', progress: 'progress', settings: 'settings', contrast: 'contrast',
        pool: 'pool', 'exam-ready': 'examReady', exam: 'exam', result: 'result' };
      this.root.innerHTML = `<section class="card" aria-labelledby="heading">
        <p class="callout" data-storage role="alert" ${this.storageIssue ? '' : 'hidden'}>Der Browser lässt hier keine dauerhafte Speicherung zu. Nutze für einen verlässlichen Lernstand die App über localhost oder eine Website.</p>
        ${this[views[this.view]]()}
        ${this.message ? `<p class="flash" role="alert">${escape(this.message)}</p>` : ''}
      </section>`;
      if (focus) (this.root.querySelector(`#${focus}`) || this.root.querySelector('#heading'))?.focus();
    }
  }
  if (!customElements.get('bzf-theory-trainer')) customElements.define('bzf-theory-trainer', TheoryTrainer);
})();
