# Users and homes

People enter with their own username and password, and see only the homes they have been given. Administrators enter them all and decide who else can. The home page has the homes each person can enter. To go back to it from a home, click its name, at the top left: there are **Home page and your houses** and, for administrators, **Administration**.

The home page offers to go on with the last home opened on that device, and has all of them with a search box. The button with your initial, at the top right, is for your password, the language, the units and logging out. It is also in the administration.

The light or dark appearance is chosen with the three icons of the bar: light, dark, and automatic, which follows the device. Before logging in they are at the foot of the page, and in the homes, in the menu. The choice is remembered on each device, and is the same everywhere.

![The list of people in the administration](images/people.jpg)

## Invite someone

1. In **People**, click **Invite**.
2. Choose their homes, or the groups they belong to.
3. Send them the link however you like. When they open it, they choose their username and password.

The link works once and expires after 7 days. It carries the address you have open: if they will come in from outside, create it from that address.

## What each person can do

| Permission | |
| --- | --- |
| **View** | Walks around, switches between the shared plans and their layouts, and saves images and the plan. Changes nothing, not even to try it |
| **Decorate** | Also redesigns the shared plans: moves and adds furniture, changes materials, and saves and deletes layouts. Downloads the design and the 3D model. Does not see the building work mode |
| **Building work** | Also creates, changes and deletes [plans](designs.md#plans-and-layouts), and sees those that are drafts |
| **Manage** | Also shares the plans, chooses the main one, locks plans and layouts, decides who enters that home and creates links to show it |
| **Administrator** | Enters every home and manages people, groups, permissions and the [catalogues](catalogue.md#manage-the-catalogues) |

The first four are given home by home: someone can decorate one and only view another. Whoever was an **Editor** before there was **Decorate** has **Building work**, which is what they could already do.

The last layout of a plan can only be deleted by whoever does building work, because the plan goes with it.

Whoever manages a home finds **Administration** in the same place, with only their homes and the people who enter them. They can invite someone new to those homes, and change or remove the access of others, but not their own. They do not see what other homes there are, and cannot change groups or passwords. To add someone who already has a user but is not in any of their homes, they have to ask an administrator.

In **Homes**, as in the catalogues, the homes are a list or a grid with their plans, with a search box, filters and order. **See card** opens the one of a home beside them, with who can enter it and its links. There you can give access to several people and groups at once, and marking several homes, to all of them.

**Edit**, in that card, changes the name of the home and its description, which administrators and whoever manages that home can do. The name changes everywhere, and the description is also on the home page, shortened. The address of the home stays the same, so links and saved designs go on working. Both are kept in `homes.json`, in the data folder, and go before what the files of the home say. So are the [measures of the outside](redesign.md) that whoever manages the home puts right.

### A new home

Administrators add one with **New home**, on the home page or above the list of homes in **Administration**. Give it a name and it opens empty, to [draw its walls](redesign.md#draw-a-home). Its files go to `houses`, in the data folder. Once there is a home of your own, those that come with the program are no longer shown.

### Delete a home

Administrators can delete a home with **Delete**, in its card, or several at once after marking them. Before that, it says what has been saved in it and how many people can enter, and asks to confirm. Whoever manages only that home cannot delete it.

Nobody can enter it from then on, and its links stop working. Whoever has it open is told, and can still export their design. The people and the groups stay, even with no homes, and so do the catalogues.

For 30 days it is in **Deleted houses**, a button above the list that is there only when there are some. **Restore** brings it back to the same address, with its name, its designs and images, its links and whoever could enter. **Delete for good** does not wait for the 30 days.

The homes that come with the program are deleted in the same way, and updates do not bring them back. Nor are the files of a home touched if its folder is a link to another place. To see again one of these after it has been deleted for good, take its name out of `hidden-homes.json`, in the data folder, and reload. Those that have not been deleted are shown when there is no home of yours.

**People** and **Groups** work in the same way. **See card** opens what someone can enter and their groups, or who is in a group. People can be seen by groups, which open and close with a click, and found by group, by home, or by whether they are invited, have no homes or are administrators. **Edit**, in the card, changes the name. Tick several to give them homes, or to add them to groups, at once. Administrators can also delete them with **Delete**, after confirming it: all of them are deleted or none, and it cannot be undone. Deleting a person leaves the designs they saved and the view-only links they created; deleting a group does not delete its people. Nobody can delete themselves. Each list is remembered on that device as you left it.

## Groups

A group gives the same homes to several people. If someone has a home on their own and also through a group, the greater permission wins. To take away what a group gives, take the person out of the group.

## Show a home without a user

To show a home to a client or a friend, without giving them a user, create a link. It is on the card of the home, in **View-only links**, and administrators and whoever manages the home can create it.

1. Write who it is for, choose when it expires and which designs it shows. It opens on the first one you choose.
2. Copy the link and send it. **Copy link** gives it again whenever you need it.

Whoever has the link only looks: they walk around it, open doors, change the light, switch between the designs you chose and save images and the plan. They cannot redesign, move or try anything, or download the design or the 3D model. They do not see the other homes, the other designs by name, or who else enters. Each design is of the whole house, with its floors and its garages. Links made when designs were of one floor go on showing only that one. They see each design as it is saved at that moment. Layouts of a plan that is a draft cannot be chosen, and if a plan becomes a draft, the links stop showing its layouts: the web says which links before doing it.

Each link has a secret part that cannot be guessed. The server keeps it in the data folder, in a file that only it can read, and gives it only to administrators and whoever manages that home. Anyone it is forwarded to can also open it, so create one for each person: that way you can cancel one without touching the others. Cancelling it closes it at once to whoever loads the page again; what is already open on a screen stays there until it is closed.

The files of the home travel to the browser of whoever looks at it, as with any web: someone with technical knowledge could keep a copy, including the present layout and the proposals of the home.

The link carries the address you have open, and only works for those who can reach that address. See [Show it to someone without Tailscale](tailscale.md#show-it-to-someone-without-tailscale).

## Passwords and sessions

A session lasts 90 days on each device. Changing the password closes it on the others.

If someone forgets theirs, their card has a button that creates a link to set another, valid for 24 hours. If it is the only administrator who forgets it, on the server:

```sh
docker compose exec dollhaus node server/password.mjs <username>
```

## Copies

Users, homes and designs are files in the data folder. Copy that folder and you have everything: see [Update and back up](install.md#update-and-back-up).
