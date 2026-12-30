# Communauté Unravel

Les projets, modèles et préréglages partagés par les utilisateurs d'**Unravel**. Ils s'affichent directement dans l'application, onglet **Communauté** et sur l'accueil.

## Partager une création
1. Dans Unravel, ouvre ton projet puis **Exporter** et choisis le **paquet de projet**, avec l'option pour la communauté. Tu obtiens un fichier `.absproj`.
2. Mets ce fichier dans un `.zip` (GitHub n'accepte pas les `.absproj` directement).
3. Ouvre le [formulaire de partage](../../issues/new?template=partager.yml), remplis-le et dépose le `.zip`.

Une personne vérifie chaque partage avant de le mettre en ligne. Lis d'abord les [règles](REGLES.md).

## Retirer une création
Ouvre une [demande](../../issues/new) avec le nom de la création. Si elle est à toi, ou si elle enfreint les règles, elle est retirée.

## Pour la personne qui gère le dépôt
`node outils/ajouter.mjs chemin/du/fichier.absproj` range le paquet, sort sa miniature et met `index.json` à jour. Il reste à envoyer les changements.
