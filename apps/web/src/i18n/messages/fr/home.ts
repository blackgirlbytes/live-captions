import type { home as en } from "../en/home";

export const home: typeof en = {
  hero: {
    title: "Sous-titres et doublage en direct pour tous vos flux.",
    body: "Collez un flux pour le sous-titrer en direct, ou écoutez-le doublé avec l’extension.",
    orTry: "Ou essayez-en un",
  },
  promo: {
    title: "Heard en action",
    body: "Sous-titres en direct, transcription consultable et doublage, sur n’importe quelle vidéo de votre navigateur.",
    videoTitle: "Découvrez Heard",
    play: "Lire la vidéo de présentation de Heard",
  },
  examples: {
    msRachel: "Éveil des tout-petits en direct",
    skyNews: "Infos en direct 24 h/24",
  },
  form: {
    label: "Lien de la vidéo",
    placeholder: "Collez un lien YouTube ou Twitch",
    placeholderCompact: "Collez un autre lien vidéo",
    watch: "Regarder",
    watchWithCaptions: "Regarder avec sous-titres",
    open: "Ouvrir",
    errors: {
      notALink: "Collez le lien complet de la vidéo, par exemple https://www.youtube.com/watch?v=…",
      unknown: "Heard ne reconnaît pas encore ce lien. Les vidéos et directs YouTube et Twitch sont pris en charge.",
      extensionOnly: (platform) =>
        `${platform} n’autorise pas l’intégration de ses directs : Heard ne peut donc pas lire ce lien ici. Ouvrez-le sur ${platform} et activez les sous-titres avec l’extension Chrome de Heard.`,
      clip: "Les clips Twitch ne peuvent pas encore être sous-titrés ici. Collez plutôt le lien de la chaîne ou de la vidéo, ou ouvrez le clip sur Twitch avec l’extension Chrome de Heard.",
      channel:
        "Les liens de chaîne comme @handle/live ne peuvent pas être ouverts directement. Ouvrez le direct sur YouTube, copiez le lien de la vidéo (youtube.com/watch?v=… ou youtube.com/live/…) et collez-le ici.",
    },
  },
  how: {
    title: "Comment ça marche",
    intro: "Heard écoute l’onglet lui-même, donc ça marche même quand une vidéo n’a pas de sous-titres.",
    pasteTitle: "Collez un lien",
    pasteBody: "N’importe quelle vidéo ou direct YouTube.",
    pasteNow: "Collez-en un",
    startTitle: "Cliquez sur Sous-titrer",
    startBody: "Heard demande à Chrome cet onglet uniquement.",
    shareTitle: "Partagez l’audio de l’onglet",
    shareBody: "Choisissez « Cet onglet » et gardez l’audio activé.",
  },
  privacy: {
    title: "Confidentialité",
    intro: "Ce que Heard entend, où ça va et ce qu’il conserve.",
    openSource: "Heard est open source.",
    policyLink: "Politique de confidentialité de l’extension Chrome",
    captionsBy: "Sous-titres par",
    captionsAfter: ".",
    onlyTabTitle: "Seulement l’onglet choisi",
    onlyTabBody: "Rien d’autre n’est écouté.",
    sentTitle: "Envoyé à Deepgram pendant le sous-titrage",
    sentBody: "Arrêtez les sous-titres, l’envoi s’arrête.",
    savedTitle: "Rien n’est enregistré",
    savedBody: "Fermez l’onglet et la transcription disparaît.",
    artTab: "Onglet",
    artCaptionsOn: "Sous-titres activés",
  },
  art: {
    startCaptions: "Sous-titrer",
    thisTab: "Cet onglet",
    window: "Fenêtre",
    screen: "Écran",
    alsoShareAudio: "Partager l’audio",
    cancel: "Annuler",
    share: "Partager",
  },
};
