import { CallScreen, FeedScreen, LoopScreen, StoryScreen } from './PhoneScreens'

/** Écrans affichés par le téléphone de la section épinglée, dans l'ordre du scroll. */
export const SCREENS = [
  { id: 'feed', title: 'Le fil', text: 'Les publications de vos proches, sans bruit. Stories en haut, likes en un geste.', Screen: FeedScreen },
  { id: 'story', title: 'Les stories', text: 'Un moment, 24 heures. Photo, vidéo ou texte sur fond coloré.', Screen: StoryScreen },
  { id: 'loops', title: 'Les loops', text: 'Des vidéos courtes verticales, plein écran, qui défilent au pouce.', Screen: LoopScreen },
  { id: 'call', title: 'Les appels', text: 'Retrouvez-vous en vidéo, avec des filtres pour le plaisir.', Screen: CallScreen },
]
