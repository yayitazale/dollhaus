# Users and homes

People enter with their own username and password, and see only the homes they have been given. Administrators enter them all and decide who else can. Click the name of the home, at the top left: it opens the homes each person can enter, **Your account** and, for administrators, **Administration**.

![The list of people in the administration](images/people.jpg)

## Invite someone

1. In **People**, click **Invite**.
2. Choose their homes, or the groups they belong to.
3. Send them the link however you like. When they open it, they choose their username and password.

The link works once and expires after 7 days. It carries the address you have open: if they will come in from outside, create it from that address.

## What each person can do

| Permission | |
| --- | --- |
| **View** | Walks around, opens the designs and tries changes, without saving them |
| **View and save** | Also saves, changes and deletes designs |
| **Administrator** | Enters every home and manages people |

On the page of a home, you can give access to several people and groups at once.

## Groups

A group gives the same homes to several people. If someone has a home on their own and also through a group, the greater permission wins. To take away what a group gives, take the person out of the group.

## Passwords and sessions

A session lasts 90 days on each device. Changing the password closes it on the others.

If someone forgets theirs, their page has a button that creates a link to set another, valid for 24 hours. If it is the only administrator who forgets it, on the server:

```sh
docker compose exec dollhaus node server/password.mjs <username>
```

## Copies

Users, homes and designs are files in the data folder. Copy that folder and you have everything: see [Update and back up](install.md#update-and-back-up).
