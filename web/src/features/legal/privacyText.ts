import type { Locale } from "../../i18n/locales";

/*
 * The privacy page's text, in every language.
 *
 * Why not in i18n/messages like every other text: English messages are part of the home page's
 * download, and this is ~2 KB of text that few visitors open. Here it sits in the privacy page's
 * own chunk, which loads only on /privacy.
 *
 * KEEP IT TRUE (CLAUDE.md): when the site starts storing something new, or uses a new service,
 * change this page in the same PR. Then change UPDATED.
 * Sources for each claim: docs/CODE_AUDIT.md, notes on S18/S19.
 */

/** Who answers questions about the data: the owner's own inbox (owner's choice, SERVER_SETUP §7). */
export const CONTACT_EMAIL = "bodynody1@gmail.com";
/** Who runs the site (the "controller" in GDPR terms). */
export const OPERATOR = "A. Elshafey";
/** The day this text last changed (YYYY-MM-DD). */
export const UPDATED = "2026-12-09";

export interface PrivacySection {
  heading: string;
  /** Plain paragraphs. "{email}" becomes a mail link to CONTACT_EMAIL, "{operator}" the name. */
  paragraphs?: string[];
  items?: string[];
}

/** The sections, in page order. Every language must have every one (TypeScript checks). */
export const SECTION_KEYS = ["who", "browsing", "location", "account", "services", "retention", "why", "rights", "cookies"] as const;

export interface PrivacyText {
  tabTitle: string;
  heroLead: string;
  heroAccent: string;
  intro: string;
  /** "{date}" becomes UPDATED, formatted for the language. */
  updated: string;
  sections: Record<(typeof SECTION_KEYS)[number], PrivacySection>;
  /** The link under "Your rights". */
  profileLink: string;
}

const en: PrivacyText = {
  tabTitle: "Privacy",
  heroLead: "Your data,",
  heroAccent: "plainly.",
  intro: "What UrConnections stores, why, for how long, and who else sees it. No ads, no analytics, no trackers.",
  updated: "Last updated: {date}",
  profileLink: "Go to your profile",
  sections: {
    who: {
      heading: "Who runs this site",
      paragraphs: [
        "UrConnections is a free, non-commercial site run by {operator}, who is responsible for your data. For any question about it, write to {email}.",
      ],
    },
    browsing: {
      heading: "When you just browse",
      paragraphs: ["Guests get no cookies, and nothing you do is tied to you as a person."],
      items: [
        "Your browser keeps a few settings on your device: your language, your answer to the location question, your last search, and which groups you opened from here. They never leave your device, and clearing this site's data in your browser removes them.",
        "Our server writes a line for each request it answers, with your IP address and browser. The logs have a fixed size, so old lines are deleted automatically as new ones arrive.",
        "When you click “Connect now”, the group's “opened via UrConnections” number may go up. For guests we count an anonymous code made from your IP address and browser with a secret that changes every day and is never saved, so it can't be traced back to you. These codes are deleted the next day.",
      ],
    },
    location: {
      heading: "Showing groups near you",
      paragraphs: [
        "Only if you answer yes to “Show groups near you?”. Your browser then asks ipapi.co, a location service, for your country and city, which sends them your IP address. The result stays in your browser for 6 hours; we don't store it. If you answer no, nothing is sent, and the question comes back after 6 hours.",
      ],
    },
    account: {
      heading: "When you have an account",
      items: [
        "Your email address, and your password stored only as a one-way hash: nobody, including us, can read it.",
        "What you add to your profile: name, phone, country, city and picture, all optional. Nobody else sees them on the site.",
        "Your groups. Their title, description, place and link are public: that's what the site is for.",
        "Groups you report. Only admins see your reports, with your email address.",
        "For each device you're signed in on: the sign-in cookie, and that device's IP address and browser, until you sign out or after 30 days without a visit.",
        "If you sign in with Google, Google tells us your email address, your name and an account number. Nothing else.",
      ],
    },
    services: {
      heading: "Services we use",
      paragraphs: ["We don't sell your data or share it with anyone else. Some of these services are outside the EU (Singapore, and mainly the United States)."],
      items: [
        "OVHcloud rents us the server where the site and its database run. The server is in Singapore, outside the EU; OVHcloud covers this with the EU's standard contractual clauses.",
        "Resend delivers our emails (confirming your address, resetting your password, telling you an account was deleted). It keeps delivery logs for 30 days.",
        "Cloudflare runs our domain's address book (DNS) and keeps our backup copies.",
        "Google, only if you sign in with Google.",
        "ipapi.co, only if you allow location detection.",
      ],
    },
    retention: {
      heading: "How long we keep it",
      items: [
        "Your account and everything in it: until you delete the account. Deleting removes it at once, together with your groups and picture, and signs you out on every device.",
        "Backup copies, made in case the server breaks: up to 14 days on our server and 30 days at Cloudflare. After that they're deleted too, including pictures you replaced or removed.",
        "Our host's automatic copy of the whole server: 24 hours, then the next day's copy replaces it.",
        "Sign-in records: until you sign out, or 30 days without a visit.",
        "Server logs: until newer lines replace them.",
      ],
    },
    why: {
      heading: "Why we may use it",
      items: [
        "Your account and groups: to provide the service you signed up for (GDPR art. 6(1)(b)).",
        "Logs, limits and reports: to keep the site safe and free of abuse, our legitimate interest (art. 6(1)(f)).",
        "Location detection: your consent, given by answering yes (art. 6(1)(a)).",
      ],
    },
    rights: {
      heading: "Your rights",
      items: [
        "See and correct your data on your profile page.",
        "Delete your account and everything in it with “Delete account” at the bottom of your profile.",
        "Ask us for a copy of your data, or anything else about it, at {email}.",
        "Complain to the data protection authority of your country.",
      ],
    },
    cookies: {
      heading: "Cookies",
      paragraphs: [
        "Only two, and only for signing in, so there's no cookie banner: the sign-in cookie (until you sign out, or 30 days without a visit), and a short one that lasts 10 minutes while you sign in with Google.",
      ],
    },
  },
};

const it: PrivacyText = {
  tabTitle: "Privacy",
  heroLead: "I tuoi dati,",
  heroAccent: "in chiaro.",
  intro: "Cosa conserva UrConnections, perché, per quanto tempo e chi altro lo vede. Niente pubblicità, niente statistiche, niente tracciamento.",
  updated: "Ultimo aggiornamento: {date}",
  profileLink: "Vai al tuo profilo",
  sections: {
    who: {
      heading: "Chi gestisce questo sito",
      paragraphs: [
        "UrConnections è un sito gratuito e senza scopo di lucro gestito da {operator}, responsabile dei tuoi dati. Per qualsiasi domanda, scrivi a {email}.",
      ],
    },
    browsing: {
      heading: "Quando navighi soltanto",
      paragraphs: ["Gli ospiti non ricevono cookie, e nulla di ciò che fai è collegato a te come persona."],
      items: [
        "Il tuo browser conserva alcune impostazioni sul tuo dispositivo: la lingua, la tua risposta alla domanda sulla posizione, la tua ultima ricerca e i gruppi che hai aperto da qui. Non lasciano mai il tuo dispositivo, e cancellando i dati di questo sito nel browser vengono rimosse.",
        "Il nostro server scrive una riga per ogni richiesta a cui risponde, con il tuo indirizzo IP e il tuo browser. I log hanno una dimensione fissa, quindi le righe vecchie vengono eliminate automaticamente man mano che arrivano quelle nuove.",
        "Quando clicchi “Unisciti ora”, il numero “aperto tramite UrConnections” del gruppo può aumentare. Per gli ospiti contiamo un codice anonimo creato dal tuo indirizzo IP e dal tuo browser con un segreto che cambia ogni giorno e non viene mai salvato, quindi non può essere ricondotto a te. Questi codici vengono eliminati il giorno dopo.",
      ],
    },
    location: {
      heading: "Mostrare i gruppi vicino a te",
      paragraphs: [
        "Solo se rispondi sì a “Vuoi vedere i gruppi vicino a te?”. Il tuo browser chiede allora a ipapi.co, un servizio di localizzazione, il tuo paese e la tua città, inviandogli il tuo indirizzo IP. Il risultato resta nel tuo browser per 6 ore; noi non lo conserviamo. Se rispondi no, non viene inviato nulla, e la domanda torna dopo 6 ore.",
      ],
    },
    account: {
      heading: "Quando hai un account",
      items: [
        "Il tuo indirizzo email, e la tua password conservata solo come hash non reversibile: nessuno, nemmeno noi, può leggerla.",
        "Ciò che aggiungi al tuo profilo: nome, telefono, paese, città e foto, tutti facoltativi. Nessun altro li vede sul sito.",
        "I tuoi gruppi. Titolo, descrizione, luogo e link sono pubblici: il sito serve a questo.",
        "I gruppi che segnali. Solo gli amministratori vedono le tue segnalazioni, con il tuo indirizzo email.",
        "Per ogni dispositivo su cui hai effettuato l'accesso: il cookie di accesso, e l'indirizzo IP e il browser di quel dispositivo, finché non esci o dopo 30 giorni senza visite.",
        "Se accedi con Google, Google ci comunica il tuo indirizzo email, il tuo nome e un numero di account. Nient'altro.",
      ],
    },
    services: {
      heading: "Servizi che usiamo",
      paragraphs: ["Non vendiamo i tuoi dati e non li condividiamo con nessun altro. Alcuni di questi servizi si trovano fuori dall'UE (a Singapore e soprattutto negli Stati Uniti)."],
      items: [
        "OVHcloud ci affitta il server su cui girano il sito e il suo database. Il server si trova a Singapore, fuori dall'UE; OVHcloud lo tutela con le clausole contrattuali standard dell'UE.",
        "Resend consegna le nostre email (conferma dell'indirizzo, reimpostazione della password, avviso di account eliminato). Conserva i registri di consegna per 30 giorni.",
        "Cloudflare gestisce la rubrica del nostro dominio (DNS) e custodisce le nostre copie di backup.",
        "Google, solo se accedi con Google.",
        "ipapi.co, solo se permetti il rilevamento della posizione.",
      ],
    },
    retention: {
      heading: "Per quanto tempo li conserviamo",
      items: [
        "Il tuo account e tutto ciò che contiene: finché non elimini l'account. L'eliminazione è immediata, insieme ai tuoi gruppi e alla tua foto, ed esci da tutti i dispositivi.",
        "Copie di backup, fatte nel caso il server si guasti: fino a 14 giorni sul nostro server e 30 giorni presso Cloudflare. Poi vengono eliminate anche quelle, comprese le foto che hai sostituito o rimosso.",
        "La copia automatica dell'intero server fatta dal nostro hosting: 24 ore, poi la sostituisce quella del giorno dopo.",
        "Dati di accesso: finché non esci, o dopo 30 giorni senza visite.",
        "Log del server: finché righe più recenti non li sostituiscono.",
      ],
    },
    why: {
      heading: "Perché possiamo usarli",
      items: [
        "Il tuo account e i tuoi gruppi: per fornire il servizio a cui ti sei iscritto (GDPR art. 6(1)(b)).",
        "Log, limiti e segnalazioni: per mantenere il sito sicuro e libero da abusi, nostro legittimo interesse (art. 6(1)(f)).",
        "Rilevamento della posizione: il tuo consenso, dato rispondendo sì (art. 6(1)(a)).",
      ],
    },
    rights: {
      heading: "I tuoi diritti",
      items: [
        "Vedere e correggere i tuoi dati nella pagina del profilo.",
        "Eliminare il tuo account e tutto ciò che contiene con “Elimina account” in fondo al tuo profilo.",
        "Chiederci una copia dei tuoi dati, o qualsiasi altra cosa che li riguardi, a {email}.",
        "Presentare un reclamo all'autorità per la protezione dei dati del tuo paese.",
      ],
    },
    cookies: {
      heading: "Cookie",
      paragraphs: [
        "Solo due, e solo per l'accesso, quindi niente banner dei cookie: il cookie di accesso (finché non esci, o dopo 30 giorni senza visite) e uno breve che dura 10 minuti mentre accedi con Google.",
      ],
    },
  },
};

const de: PrivacyText = {
  tabTitle: "Datenschutz",
  heroLead: "Deine Daten,",
  heroAccent: "klar erklärt.",
  intro: "Was UrConnections speichert, warum, wie lange und wer es sonst noch sieht. Keine Werbung, keine Statistik, kein Tracking.",
  updated: "Zuletzt aktualisiert: {date}",
  profileLink: "Zu deinem Profil",
  sections: {
    who: {
      heading: "Wer diese Seite betreibt",
      paragraphs: [
        "UrConnections ist eine kostenlose, nicht kommerzielle Seite, betrieben von {operator}, verantwortlich für deine Daten. Bei Fragen dazu schreib an {email}.",
      ],
    },
    browsing: {
      heading: "Wenn du nur stöberst",
      paragraphs: ["Gäste bekommen keine Cookies, und nichts, was du tust, wird mit dir als Person verbunden."],
      items: [
        "Dein Browser speichert ein paar Einstellungen auf deinem Gerät: deine Sprache, deine Antwort auf die Standortfrage, deine letzte Suche und welche Gruppen du von hier aus geöffnet hast. Sie verlassen dein Gerät nie, und wenn du die Daten dieser Seite im Browser löschst, sind sie weg.",
        "Unser Server schreibt für jede Anfrage, die er beantwortet, eine Zeile mit deiner IP-Adresse und deinem Browser. Die Logs haben eine feste Größe, alte Zeilen werden also automatisch gelöscht, wenn neue hinzukommen.",
        "Wenn du auf „Jetzt beitreten“ klickst, kann die Zahl „über UrConnections geöffnet“ der Gruppe steigen. Für Gäste zählen wir einen anonymen Code aus deiner IP-Adresse und deinem Browser, gebildet mit einem Geheimnis, das sich jeden Tag ändert und nie gespeichert wird. So lässt er sich nicht auf dich zurückführen. Diese Codes werden am nächsten Tag gelöscht.",
      ],
    },
    location: {
      heading: "Gruppen in deiner Nähe anzeigen",
      paragraphs: [
        "Nur wenn du „Gruppen in deiner Nähe anzeigen?“ mit Ja beantwortest. Dein Browser fragt dann ipapi.co, einen Standortdienst, nach deinem Land und deiner Stadt und sendet dabei deine IP-Adresse. Das Ergebnis bleibt 6 Stunden in deinem Browser; wir speichern es nicht. Wenn du Nein sagst, wird nichts gesendet, und die Frage kommt nach 6 Stunden wieder.",
      ],
    },
    account: {
      heading: "Wenn du ein Konto hast",
      items: [
        "Deine E-Mail-Adresse und dein Passwort, gespeichert nur als Einweg-Hash: Niemand, auch wir nicht, kann es lesen.",
        "Was du in deinem Profil angibst: Name, Telefon, Land, Stadt und Bild, alles freiwillig. Niemand sonst sieht es auf der Seite.",
        "Deine Gruppen. Titel, Beschreibung, Ort und Link sind öffentlich: Dafür ist die Seite da.",
        "Gruppen, die du meldest. Nur Admins sehen deine Meldungen, mit deiner E-Mail-Adresse.",
        "Für jedes Gerät, auf dem du angemeldet bist: das Anmelde-Cookie sowie IP-Adresse und Browser dieses Geräts, bis du dich abmeldest oder nach 30 Tagen ohne Besuch.",
        "Wenn du dich mit Google anmeldest, teilt Google uns deine E-Mail-Adresse, deinen Namen und eine Kontonummer mit. Sonst nichts.",
      ],
    },
    services: {
      heading: "Dienste, die wir nutzen",
      paragraphs: ["Wir verkaufen deine Daten nicht und geben sie an niemanden sonst weiter. Einige dieser Dienste sitzen außerhalb der EU (in Singapur und vor allem in den USA)."],
      items: [
        "OVHcloud vermietet uns den Server, auf dem die Seite und ihre Datenbank laufen. Der Server steht in Singapur, außerhalb der EU; OVHcloud sichert das mit den Standardvertragsklauseln der EU ab.",
        "Resend stellt unsere E-Mails zu (Adresse bestätigen, Passwort zurücksetzen, Hinweis auf ein gelöschtes Konto). Es bewahrt Zustellprotokolle 30 Tage auf.",
        "Cloudflare betreibt das Adressbuch unserer Domain (DNS) und bewahrt unsere Sicherungskopien auf.",
        "Google, nur wenn du dich mit Google anmeldest.",
        "ipapi.co, nur wenn du die Standorterkennung erlaubst.",
      ],
    },
    retention: {
      heading: "Wie lange wir sie aufbewahren",
      items: [
        "Dein Konto und alles darin: bis du das Konto löschst. Das Löschen wirkt sofort, zusammen mit deinen Gruppen und deinem Bild, und meldet dich auf allen Geräten ab.",
        "Sicherungskopien für den Fall, dass der Server ausfällt: bis zu 14 Tage auf unserem Server und 30 Tage bei Cloudflare. Danach werden auch sie gelöscht, einschließlich ersetzter oder entfernter Bilder.",
        "Die automatische Kopie des ganzen Servers bei unserem Hoster: 24 Stunden, dann ersetzt sie die Kopie des nächsten Tages.",
        "Anmeldedaten: bis du dich abmeldest, oder nach 30 Tagen ohne Besuch.",
        "Server-Logs: bis neuere Zeilen sie ersetzen.",
      ],
    },
    why: {
      heading: "Warum wir sie nutzen dürfen",
      items: [
        "Dein Konto und deine Gruppen: um den Dienst zu erbringen, für den du dich angemeldet hast (DSGVO Art. 6 Abs. 1 lit. b).",
        "Logs, Limits und Meldungen: um die Seite sicher und frei von Missbrauch zu halten, unser berechtigtes Interesse (Art. 6 Abs. 1 lit. f).",
        "Standorterkennung: deine Einwilligung, die du mit Ja gibst (Art. 6 Abs. 1 lit. a).",
      ],
    },
    rights: {
      heading: "Deine Rechte",
      items: [
        "Deine Daten auf deiner Profilseite ansehen und korrigieren.",
        "Dein Konto und alles darin mit „Konto löschen“ unten in deinem Profil löschen.",
        "Uns unter {email} um eine Kopie deiner Daten bitten oder alles andere dazu fragen.",
        "Dich bei der Datenschutzbehörde deines Landes beschweren.",
      ],
    },
    cookies: {
      heading: "Cookies",
      paragraphs: [
        "Nur zwei, und nur für die Anmeldung, deshalb gibt es keinen Cookie-Banner: das Anmelde-Cookie (bis du dich abmeldest, oder 30 Tage ohne Besuch) und ein kurzes, das 10 Minuten gilt, während du dich mit Google anmeldest.",
      ],
    },
  },
};

const fr: PrivacyText = {
  tabTitle: "Confidentialité",
  heroLead: "Vos données,",
  heroAccent: "clairement.",
  intro: "Ce que UrConnections conserve, pourquoi, combien de temps, et qui d'autre le voit. Pas de publicité, pas de statistiques, pas de pistage.",
  updated: "Dernière mise à jour : {date}",
  profileLink: "Aller à votre profil",
  sections: {
    who: {
      heading: "Qui gère ce site",
      paragraphs: [
        "UrConnections est un site gratuit et non commercial géré par {operator}, responsable de vos données. Pour toute question à ce sujet, écrivez à {email}.",
      ],
    },
    browsing: {
      heading: "Quand vous naviguez simplement",
      paragraphs: ["Les visiteurs ne reçoivent aucun cookie, et rien de ce que vous faites n'est lié à vous en tant que personne."],
      items: [
        "Votre navigateur garde quelques réglages sur votre appareil : votre langue, votre réponse à la question sur la position, votre dernière recherche, et les groupes que vous avez ouverts depuis ici. Ils ne quittent jamais votre appareil, et effacer les données de ce site dans votre navigateur les supprime.",
        "Notre serveur écrit une ligne pour chaque requête à laquelle il répond, avec votre adresse IP et votre navigateur. Les journaux ont une taille fixe : les anciennes lignes sont donc supprimées automatiquement à mesure que de nouvelles arrivent.",
        "Quand vous cliquez sur « Rejoindre », le nombre « ouvert via UrConnections » du groupe peut augmenter. Pour les visiteurs, nous comptons un code anonyme créé à partir de votre adresse IP et de votre navigateur avec un secret qui change chaque jour et n'est jamais enregistré : il ne peut donc pas remonter jusqu'à vous. Ces codes sont supprimés le lendemain.",
      ],
    },
    location: {
      heading: "Afficher les groupes près de vous",
      paragraphs: [
        "Seulement si vous répondez oui à « Afficher les groupes près de chez vous ? ». Votre navigateur demande alors à ipapi.co, un service de localisation, votre pays et votre ville, ce qui lui transmet votre adresse IP. Le résultat reste dans votre navigateur pendant 6 heures ; nous ne le conservons pas. Si vous répondez non, rien n'est envoyé, et la question revient après 6 heures.",
      ],
    },
    account: {
      heading: "Quand vous avez un compte",
      items: [
        "Votre adresse e-mail, et votre mot de passe conservé uniquement sous forme d'empreinte irréversible : personne, pas même nous, ne peut le lire.",
        "Ce que vous ajoutez à votre profil : nom, téléphone, pays, ville et photo, tous facultatifs. Personne d'autre ne les voit sur le site.",
        "Vos groupes. Leur titre, leur description, leur lieu et leur lien sont publics : c'est le but du site.",
        "Les groupes que vous signalez. Seuls les administrateurs voient vos signalements, avec votre adresse e-mail.",
        "Pour chaque appareil sur lequel vous êtes connecté : le cookie de connexion, ainsi que l'adresse IP et le navigateur de cet appareil, jusqu'à ce que vous vous déconnectiez ou après 30 jours sans visite.",
        "Si vous vous connectez avec Google, Google nous communique votre adresse e-mail, votre nom et un numéro de compte. Rien d'autre.",
      ],
    },
    services: {
      heading: "Les services que nous utilisons",
      paragraphs: ["Nous ne vendons pas vos données et ne les partageons avec personne d'autre. Certains de ces services se trouvent hors de l'UE (à Singapour, et surtout aux États-Unis)."],
      items: [
        "OVHcloud nous loue le serveur sur lequel tournent le site et sa base de données. Le serveur se trouve à Singapour, hors de l'UE ; OVHcloud encadre ce transfert par les clauses contractuelles types de l'UE.",
        "Resend distribue nos e-mails (confirmation de votre adresse, réinitialisation du mot de passe, avis de suppression du compte). Il conserve les journaux d'envoi 30 jours.",
        "Cloudflare gère l'annuaire de notre domaine (DNS) et conserve nos copies de sauvegarde.",
        "Google, seulement si vous vous connectez avec Google.",
        "ipapi.co, seulement si vous autorisez la détection de la position.",
      ],
    },
    retention: {
      heading: "Combien de temps nous les gardons",
      items: [
        "Votre compte et tout ce qu'il contient : jusqu'à ce que vous le supprimiez. La suppression est immédiate, avec vos groupes et votre photo, et vous déconnecte de tous vos appareils.",
        "Les copies de sauvegarde, faites au cas où le serveur tomberait en panne : jusqu'à 14 jours sur notre serveur et 30 jours chez Cloudflare. Ensuite elles sont supprimées aussi, y compris les photos que vous avez remplacées ou retirées.",
        "La copie automatique de tout le serveur faite par notre hébergeur : 24 heures, puis la copie du lendemain la remplace.",
        "Les données de connexion : jusqu'à ce que vous vous déconnectiez, ou après 30 jours sans visite.",
        "Les journaux du serveur : jusqu'à ce que des lignes plus récentes les remplacent.",
      ],
    },
    why: {
      heading: "Pourquoi nous pouvons les utiliser",
      items: [
        "Votre compte et vos groupes : pour fournir le service auquel vous vous êtes inscrit (RGPD art. 6, paragraphe 1, point b).",
        "Journaux, limites et signalements : pour garder le site sûr et sans abus, notre intérêt légitime (art. 6, paragraphe 1, point f).",
        "Détection de la position : votre consentement, donné en répondant oui (art. 6, paragraphe 1, point a).",
      ],
    },
    rights: {
      heading: "Vos droits",
      items: [
        "Voir et corriger vos données sur votre page de profil.",
        "Supprimer votre compte et tout ce qu'il contient avec « Supprimer le compte » en bas de votre profil.",
        "Nous demander une copie de vos données, ou toute autre question à leur sujet, à {email}.",
        "Déposer une réclamation auprès de l'autorité de protection des données de votre pays.",
      ],
    },
    cookies: {
      heading: "Cookies",
      paragraphs: [
        "Seulement deux, et uniquement pour la connexion, donc pas de bandeau cookies : le cookie de connexion (jusqu'à ce que vous vous déconnectiez, ou 30 jours sans visite), et un cookie court qui dure 10 minutes pendant que vous vous connectez avec Google.",
      ],
    },
  },
};

export const PRIVACY_TEXT: Record<Locale, PrivacyText> = { en, it, de, fr };
