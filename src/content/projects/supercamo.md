---
title: 'SuperCamo'
description: "Camo-inspired ODM for NeDB, built specifically for BigfootDS' needs."
pubDate: '2024-09-24'
heroImage: '/projects/supe/SuperCamo.png'
section: 'Libraries and packages'
purpose: 'Node.js · Database'
links:
  - label: 'Documentation'
    href: 'https://bigfootds.github.io/supercamo/'
  - label: 'GitHub'
    href: 'https://github.com/BigfootDS/supercamo'
  - label: 'npm'
    href: 'https://www.npmjs.com/package/@bigfootds/supercamo'
---

SuperCamo is a Camo-inspired object data modeller (ODM) for NeDB, built specifically for BigfootDS' needs.

This package was inspired by Scott Robinson's [Camo](https://github.com/scottwrobinson/camo) ODM - but BigfootDS had some specific needs and an urge to try out TypeScript. We greatly appreciate what Camo is and does!

## The what

- NeDB compatibility
- Treat multiple NeDB datastores as a singular database
- Allow concurrent connections to multiple databases
- ODM-style wrapping around NeDB datastores
- Modern JavaScript implementations
- Leaning on standard NodeJS functions and APIs more than ever before to minimize production dependencies

## The nitty-gritty

- Built using NodeJS version 20, looking _forward_ only.
- Built to depend on this particular flavour of NeDB:
	- [@seald-io/nedb](https://github.com/seald/nedb)

## The installation

In your NodeJS project, you can run this command to install this package:

```bash
npm install @bigfootds/supercamo
```

## The usage

Please dig into the [documentation website](https://bigfootds.github.io/supercamo/) for examples and package reference information.