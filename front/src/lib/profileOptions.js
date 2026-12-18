import { Globe2, Lock, Users } from 'lucide-react'

/* Listes de choix du profil (partagées entre l'éditeur et la page profil). */
export const GENDERS = ['Femme', 'Homme', 'Non binaire', 'Je préfère ne pas le dire']
export const RELATIONSHIPS = ['Célibataire', 'En couple', 'Fiancé·e', 'Marié·e', 'C’est compliqué', 'Je préfère ne pas le dire']
export const INTERESTS = ['Musique', 'Afrobeat', 'Photo', 'Voyage', 'Football', 'Basket', 'Cuisine', 'Mode', 'Cinéma', 'Danse', 'Tech', 'Lecture', 'Art', 'Gaming', 'Nature', 'Entrepreneuriat']
export const LANGUAGES = ['Français', 'Anglais', 'Swahili', 'Wolof', 'Lingala', 'Yoruba', 'Haoussa', 'Arabe', 'Amharique', 'Zoulou', 'Portugais', 'Kinyarwanda']
export const VISIBILITY = [
  { id: 'public', label: 'Public', icon: Globe2 },
  { id: 'friends', label: 'Amis', icon: Users },
  { id: 'me', label: 'Moi uniquement', icon: Lock },
]
