# Getting started

Dollhaus shows a home in 3D in your browser. It comes with an invented house, so you can look at everything before making yours.

::: warning Work in progress
Dollhaus is still being made and changes often. Until version 1.0, keep a [copy](install.md#update-and-back-up) of your data folder before updating.
:::

## Try it without installing

The [demo](https://yayitazale.github.io/dollhaus/demo/) is the sample house, complete. Change whatever you like in it: nothing is saved, and it is as new when you open it again.

## With Docker

You need [Docker](https://docs.docker.com/get-started/get-docker/) with Compose.

```sh
git clone https://github.com/yayitazale/dollhaus.git
cd dollhaus
docker compose up -d --build
docker compose logs dollhaus     # shows the code to create the first user
```

Open <http://localhost:8080>, write the code and create your user, who is the administrator. [Install](install.md) has the rest: Unraid, updates and copies.

## Without Docker

With Node 24:

```sh
git clone https://github.com/yayitazale/dollhaus.git
cd dollhaus
npm install
npm run dev
```

The sample house is at <http://localhost:5173>, without users. There are five more examples. `HOUSE=curved-walls npm run dev` opens a small home with a round corner and a bow window. The other four are famous: `HOUSE=red-cube npm run dev` opens the [Red Cube](credits.md#the-red-cube) that Farkas Molnár designed at the Bauhaus in 1922, `HOUSE=the-crescent` a [bungalow](credits.md#the-crescent) that Sears sold by post in 1925, `HOUSE=the-orchard` the [house](credits.md#the-orchard) that C. F. A. Voysey built for himself in 1900, and `HOUSE=steiner-house` the [one](credits.md#the-steiner-house) that Adolf Loos built in Vienna in 1910. This is also the way to see your home while your AI makes it.

## What next

- Learn to [look around](look-around.md) and to [redesign](redesign.md) with the sample house.
- [Make your own home](your-home.md) from your plan and photos.
- [Invite](users.md) whoever lives with you.
