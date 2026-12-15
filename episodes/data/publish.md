# Episode 1 publishing kit

Film: `where-does-the-data-live-1080p.mp4` (3:56, 1920x1080).

## Title

**Where Does the Data Live? How the Database Was Invented** (54 characters)

Alternates:

- You Tap a Card. How Does the Bank Know? The Story of the Database
- Rooms, Tables, Transactions: The Invention of the Database

The title asks the film's question and carries the search word "database"; the thumbnail carries the hook, so the two do not repeat each other.

## Thumbnail

Drawn by the film's own model (`src/story/thumb.ts`, `node bench/thumbs.mjs`), 16:9.

- Recommended: a bank card on its reader, on glass, with Bachman's rooms underneath. Headline: 4 TURING AWARDS / FOR ONE TAP.
- Alternate: the light walking the rooms. Headline: HOW DID IT KNOW WHERE TO LOOK?

Both were checked at 320x180 and 168x94, the sizes they appear at in lists. Nothing important sits in the bottom right corner, where the video length is shown.

## Description

```
You tap a card, and a second later a bank you have never visited agrees the money is yours to spend. Somewhere, a machine found one fact among billions. How did it know where to look?

This is the story of the database, told with one model that changes shape three times: Charles Bachman's rooms joined by doors, Edgar Codd's plain tables, and Jim Gray's transaction, with Michael Stonebraker carrying the ideas into the open software the world runs on today. It took four Turing Awards, and a good many people who never won one.

CHAPTERS
0:00 You tap a card
0:31 Bachman: rooms joined by doors
1:03 Codd: stop navigating
1:25 Ann Arbor, 1974: the two ideas meet
1:46 System R, SQL and Ingres
2:18 Two ways a bank can lose your money
2:46 Jim Gray and the transaction
3:24 Stonebraker, Ingres and Postgres
3:42 Where does the data live?

THE PEOPLE
Charles W. Bachman, Turing Award 1973
Edgar F. Codd, Turing Award 1981
Jim Gray, Turing Award 1998
Michael Stonebraker, Turing Award 2014
Also in the story: Chris Date, Donald Chamberlin, Raymond Boyce, Patricia Selinger, Eugene Wong

FURTHER READING
Charles W. Bachman, "The Programmer as Navigator", Turing Award lecture, Communications of the ACM, 1973
E. F. Codd, "A Relational Model of Data for Large Shared Data Banks", Communications of the ACM, 1970
D. D. Chamberlin and R. F. Boyce, "SEQUEL: A Structured English Query Language", 1974
M. Stonebraker, E. Wong, P. Kreps and G. Held, "The Design and Implementation of INGRES", 1976
P. G. Selinger and others, "Access Path Selection in a Relational Database Management System", 1979
Jim Gray, "The Transaction Concept: Virtues and Limitations", 1981
ACM A.M. Turing Award: https://amturing.acm.org

HOW IT WAS MADE
Science in Cinema, episode 1. Every frame is drawn by code and timed to the narration. The data on screen (customer 1042, order 77, the route costs, the $500) is invented for illustration. Narration: AI voice (ElevenLabs).

IMAGE CREDITS (via Wikimedia Commons)
Charles Bachman (2012): photo by Dennis Hamilton, derivative by YMS, CC BY 2.0, https://creativecommons.org/licenses/by/2.0/. Cropped, background removed, shown in greyscale.
Jim Gray (2006): photo by Microsoft Research, CC BY-SA 3.0 US, https://creativecommons.org/licenses/by-sa/3.0/us/. Cropped, background removed, shown in greyscale; the modified image is offered under the same licence.
Michael Stonebraker (2009): photo by Dcoetzee, CC0 public domain dedication, https://creativecommons.org/publicdomain/zero/1.0/. Cropped, background removed, shown in greyscale.
Edgar F. Codd is represented by a title page typeset for this film from the citation of his 1970 paper. It is not a photograph.

#database #computerscience #turingaward
```

Chapter times are the scene starts in the finished film, checked against the narration's word timings.

## Before publishing

- The Jim Gray photograph is share-alike (CC BY-SA). The description offers the modified image under the same licence; whether that licence reaches further than the image is a question for someone qualified, not settled here.
- Confirm the narration line ("AI voice (ElevenLabs)") matches how the voice was made.
