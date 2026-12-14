/// Original clues in small, deliberately confusable bills. These films exist
/// only in the quiz: no journal records, viewing history or network requests.
enum BoxOffice {
    private static func bill(_ theme: String, _ rows: [(Int, String, String)]) -> [Film] {
        rows.map { year, title, clue in
            Film(ref: FilmRef(path: "box-office/\(year)/\(title)", personalID: nil),
                 title: title, watched: nil, year: String(year), description: nil,
                 body: "", sources: [], posterKey: nil, quizClue: clue, quizGenres: [theme])
        }
    }

    static let films = [
        bill("Off world", [
            (1995, "Apollo 13", "Engineers on the ground empty a box of spare parts onto a table. Three lives depend on making a square filter fit a round hole."),
            (2013, "Gravity", "With each orbit, the same cloud of debris comes around again. A medical engineer has ninety minutes to find another way home."),
            (2014, "Interstellar", "A father returns from a short excursion to find a colleague much older and a backlog of birthday messages from his children."),
            (2015, "The Martian", "To resume contact with Earth, a stranded botanist digs up a piece of equipment that has been silent since the nineties."),
            (2019, "Star Wars: The Rise of Skywalker", "An inscription on a dagger could reveal the route to a hidden fleet, but the only translator is forbidden to read it aloud."),
            (2021, "Dune", "An aristocratic household takes over a lucrative mining concession. On an inspection flight, the new governor sacrifices equipment to save the crew."),
            (2022, "Avatar: The Way of Water", "A family seeking sanctuary among islanders must learn to hold their breath and communicate with their hands."),
            (2024, "Dune: Part Two", "An exiled heir earns the right to ride a colossal creature alone. A prophecy he distrusts begins to look politically useful."),
            (2024, "Alien: Romulus", "Young miners board a derelict station in search of sleeping pods. Their escape plan depends on finding enough coolant.")
        ]),
        bill("Undercover", [
            (2002, "The Bourne Identity", "A fishing crew rescues a stranger with a bank account number embedded under his skin. A deposit box only complicates matters."),
            (2006, "Casino Royale", "An intelligence officer needs a government accountant to authorize a second buy-in at a high-stakes poker table."),
            (2011, "Mission: Impossible – Ghost Protocol", "To fool two parties on different floors of a hotel, a team must first reach a server room from outside the building."),
            (2012, "Skyfall", "A stolen list of undercover agents leads a veteran operative back to his childhood estate, where the gamekeeper still lives."),
            (2020, "Tenet", "An operative watches a damaged car right itself on a motorway. He will later experience the same pursuit from the other vehicle."),
            (2021, "No Time to Die", "A retired operative living in Jamaica is drawn back into service by an old friend looking for a kidnapped scientist."),
            (2021, "Black Widow", "Four agents who once posed as a suburban family reunite over dinner. They have very different memories of the assignment."),
            (2023, "Mission: Impossible – Dead Reckoning", "A pickpocket at an airport ends up with half of a key. Even the people chasing her are unsure what it opens."),
            (2025, "Mission: Impossible – The Final Reckoning", "Divers have a narrow window to retrieve a device from a sunken submarine balanced precariously on an underwater ledge.")
        ]),
        bill("Behind closed doors", [
            (1999, "The Sixth Sense", "A child psychologist takes a new case after a former patient breaks into his home. A tape recording changes what he believes."),
            (2010, "Shutter Island", "Two federal marshals investigate a disappearance from a locked room. A storm strands them with the hospital staff."),
            (2014, "Gone Girl", "An anniversary treasure hunt takes on a sinister meaning as a husband's television appearances turn public opinion against him."),
            (2017, "Murder on the Orient Express", "A snowdrift gives a celebrated investigator a captive audience. Almost everyone aboard has a connection to an old kidnapping."),
            (2019, "Knives Out", "A nurse with a physical aversion to lying becomes an unlikely assistant to a detective investigating a novelist's death."),
            (2022, "Death on the Nile", "A newlywed couple books a private cruise to escape an unwanted guest. At the next stop, she is waiting for them."),
            (2022, "Glass Onion", "An invitation arrives in a puzzle box. One guest takes a hammer to it instead of solving the elaborate sequence of riddles."),
            (2023, "A Haunting in Venice", "A retired detective attends a séance at a former orphanage. He hopes to expose a trick but winds up investigating a crime."),
            (2022, "Where the Crawdads Sing", "A reclusive illustrator is accused of pushing a former sweetheart from a fire tower. Her defense hinges on a bus timetable.")
        ]),
        bill("Full throttle", [
            (1986, "Top Gun", "A reckless trainee gets a rude surprise on his first day of class when he recognizes the woman he met at a bar."),
            (1994, "Speed", "When a driver is injured, a commuter with a suspended license has to take the wheel and keep traffic moving."),
            (2001, "The Fast and the Furious", "An undercover officer starts ordering lunch at a neighborhood market to get closer to a crew suspected of hijacking trucks."),
            (2015, "Mad Max: Fury Road", "A convoy turns off its assigned supply route. The driver has hidden several fugitives in a tanker."),
            (2019, "Ford v Ferrari", "A car designer and a difficult driver have to satisfy a committee of executives as well as beat the clock in France."),
            (2022, "Top Gun: Maverick", "An instructor proves a seemingly impossible exercise can be done by running the course himself, without permission."),
            (2023, "Fast X", "The son of a ruined businessman splits a crew across continents. A rolling metal sphere sends cars racing through Rome."),
            (2024, "Furiosa: A Mad Max Saga", "A stolen child carries a peach pit as a reminder of home. Years later she hides beneath a newly built transport on its maiden run."),
            (2025, "F1: The Movie", "A veteran returns to a struggling team with an audacious idea: build a car that thrives in dirty air behind its rivals.")
        ]),
        bill("After dark", [
            (2002, "The Ring", "A reporter investigates a string of deaths and discovers an unlabeled videotape in a rental cabin. A caller gives her a week to live."),
            (2013, "The Conjuring", "A family's clapping game leads to a boarded-up cellar. The investigators they call in set up cameras around the farmhouse."),
            (2017, "Get Out", "A photographer visits his girlfriend's parents for the weekend. His attempt to take a discreet picture provokes a startling reaction."),
            (2018, "A Quiet Place", "A family lays trails of sand on the paths between buildings. Even a board game requires special pieces made of soft material."),
            (2019, "Us", "Intruders stand hand in hand at the end of a driveway. Each member of the vacationing family recognizes a familiar face."),
            (2021, "A Quiet Place Part II", "A radio station keeps playing the same old song. A teenage girl is convinced the title is a coded direction to safety."),
            (2022, "Smile", "After witnessing a patient's death, a therapist follows a chain of witnesses backward in search of someone who survived."),
            (2023, "Five Nights at Freddy’s", "A security guard takes his little sister to an abandoned restaurant where the old stage performers still have a devoted audience."),
            (2024, "A Quiet Place: Day One", "As crowds head for evacuation boats, a terminally ill poet and her cat travel in the opposite direction for a slice of pizza.")
        ]),
        bill("Family magic", [
            (2009, "Up", "A widower sets off for a waterfall he once promised to visit. A knock at the door reveals a young stowaway on his porch."),
            (2013, "Frozen", "A coronation ends in a public disaster. A young woman recruits an ice merchant whose livelihood has suddenly become worthless."),
            (2015, "Inside Out", "A long-distance move disrupts an unusual control room. Two of its operators have to hitch a ride on a train of thought."),
            (2017, "Coco", "A would-be musician discovers a missing piece of family history in a torn photograph on a holiday altar."),
            (2019, "Frozen II", "A mysterious voice draws two sisters into a forest cut off from the world. A dam built as a gift conceals a betrayal."),
            (2020, "Soul", "On the verge of a dream gig, a music teacher is mistaken for a mentor and assigned a student who has no interest in being born."),
            (2021, "Encanto", "The only ordinary member of a gifted family notices cracks appearing in their home on the evening of a child's ceremony."),
            (2023, "Elemental", "A city inspector finds several violations at a family shop. The owner's daughter must track down a leak to keep it open."),
            (2024, "Inside Out 2", "A weekend at hockey camp coincides with a renovation at headquarters. A new arrival starts running simulations of everything that could go wrong.")
        ]),
        bill("Secret identities", [
            (2002, "Spider-Man", "A teenager wins a wrestling match to earn money for a car. Cheated of his prize, he lets a thief run past him."),
            (2008, "The Dark Knight", "Two ferries are given a terrible choice. Each carries a device that could destroy the other before midnight."),
            (2012, "The Avengers", "A dispute breaks out on a flying command center when its guests discover what their hosts have been building in secret."),
            (2018, "Black Panther", "A dispute over a royal succession has its roots in a visit to an apartment in Oakland decades earlier."),
            (2019, "Avengers: Endgame", "A storage unit mishap brings a missing teammate back. His account of the elapsed time suggests a way to undo a catastrophe."),
            (2021, "Spider-Man: No Way Home", "After his friends are denied college admission, a teenager asks for a magical favor and keeps changing the terms mid-spell."),
            (2022, "The Batman", "A series of envelopes addressed to a masked investigator turns a corruption inquiry into a deeply personal family mystery."),
            (2023, "Guardians of the Galaxy Vol. 3", "A team breaks into a corporate archive to get a medical file. Without it, ordinary lifesaving treatment would kill their friend."),
            (2024, "Deadpool & Wolverine", "A used-car salesman is offered a place in a better universe. Instead, he goes looking for a substitute for a dead hero.")
        ]),
        bill("Show business", [
            (2001, "Moulin Rouge!", "A penniless writer is mistaken for a wealthy patron. He and a cabaret star hide messages to each other in a stage production."),
            (2002, "Chicago", "Two rival performers compete for headlines from behind bars. Their lawyer treats a press conference like a ventriloquist act."),
            (2016, "La La Land", "A missed audition, a one-woman show and a dinner interrupted by a familiar piano tune mark a couple's years together."),
            (2018, "A Star Is Born", "A touring musician hears a waitress perform in a drag bar. At his next concert, she discovers he has arranged a song she wrote."),
            (2019, "Rocketman", "A singer walks into a group therapy session still dressed for the stage. He sheds parts of his costume as he tells his story."),
            (2021, "Sing 2", "To secure a glamorous new venue, a theater troupe promises a producer an appearance by a reclusive legend they have never met."),
            (2022, "Elvis", "A carnival promoter recalls discovering a young performer and eventually arranging a hotel residency that becomes a gilded cage."),
            (2024, "Wicked", "An ambitious student and her reluctant roommate become friends after an awkward dance. An invitation to the capital tests their loyalties."),
            (2024, "A Complete Unknown", "A newcomer visits his musical idol in a hospital. A few years later, his choice of instruments divides a festival audience.")
        ]),
        bill("Animal adventures", [
            (1994, "The Lion King", "A young heir grows up in exile with two carefree companions until a childhood friend arrives looking for food."),
            (2003, "Finding Nemo", "A father follows the address printed on a dropped diving mask. His son, meanwhile, joins a daring escape committee."),
            (2007, "Ratatouille", "An unlikely partnership begins with a ruined soup. One collaborator directs the other's movements by pulling on his hair."),
            (2016, "Zootopia", "A rookie assigned to parking duty cons a small-time hustler into helping her solve a missing-persons case in forty-eight hours."),
            (2019, "The Secret Life of Pets 2", "An anxious city dweller learns courage on a farm while a friend back home tries to recover a toy from an apartment full of cats."),
            (2022, "Puss in Boots: The Last Wish", "A celebrated adventurer retires to a crowded rescue home after a doctor explains just how few chances he has left."),
            (2023, "Migration", "A cautious father finally agrees to a family trip south. A wrong turn puts the travelers in the middle of Manhattan."),
            (2024, "The Wild Robot", "A shipwreck leaves a stranger responsible for an orphaned gosling. A local fox reluctantly helps with flying lessons."),
            (2024, "Kung Fu Panda 4", "A reluctant mentor must choose a successor. A thief caught stealing from his palace offers to guide him into a distant city.")
        ]),
        bill("Against the odds", [
            (1997, "Titanic", "A search for a necklace brings an elderly woman aboard a research vessel. She recognizes the subject of a recovered sketch."),
            (1998, "Saving Private Ryan", "A captain keeps his civilian occupation a secret from his men as they cross enemy territory to deliver a message to one soldier."),
            (2014, "The Imitation Game", "A difficult mathematician recruits colleagues with a newspaper puzzle. A casual remark about a predictable greeting unlocks their problem."),
            (2017, "Dunkirk", "A week on a beach, a day on a small boat and an hour in the air converge during a desperate evacuation."),
            (2019, "1917", "With telephone lines cut, two messengers must cross abandoned trenches to call off an attack scheduled for the following morning."),
            (2019, "Little Women", "A writer negotiates the ending of her book with a publisher. His demand for a wedding becomes a bargaining chip over copyright."),
            (2023, "Oppenheimer", "Two hearings years apart revisit a scientist's political friendships. A brief conversation beside a pond is badly misinterpreted."),
            (2023, "Killers of the Flower Moon", "A returning soldier takes work as a chauffeur. His marriage becomes part of a scheme to gain control of his wife's inheritance."),
            (2024, "Gladiator II", "A prisoner brought to Rome after a coastal siege recognizes an old connection to the imperial family as he fights in the arena.")
        ]),
        bill("Forces of nature", [
            (1993, "Jurassic Park", "An inspection tour goes badly wrong when a disgruntled employee shuts down security to smuggle embryos off an island."),
            (1996, "Twister", "An estranged couple has one more field experiment to finish. The hard part is getting hundreds of tiny sensors into the air."),
            (2004, "The Day After Tomorrow", "A scientist travels north against the flow of evacuees to reach his son, who has taken shelter in a public library."),
            (2015, "San Andreas", "A rescue pilot commandeers a series of vehicles to reach his daughter as coastal cities collapse around them."),
            (2019, "Godzilla: King of the Monsters", "A stolen device capable of imitating enormous creatures' calls is used to wake a dormant rival beneath Antarctic ice."),
            (2021, "Godzilla vs. Kong", "A young girl communicates in secret with a giant being transported by sea. The expedition hopes he can guide them to a hidden world."),
            (2022, "Jurassic World Dominion", "Two scientists investigating giant locusts infiltrate a biotech facility. A separate rescue mission brings old acquaintances to the same valley."),
            (2024, "Twisters", "A former researcher returns to Oklahoma to test a radar system and clashes with a livestreaming crew that shoots fireworks into storms."),
            (2025, "Jurassic World Rebirth", "A pharmaceutical expedition needs samples from three enormous animals. A shipwrecked family becomes an unexpected addition to the party.")
        ]),
        bill("Other realms", [
            (2001, "Harry Potter and the Sorcerer’s Stone", "A boy receives an avalanche of letters at a house where he sleeps in a cupboard. His first shopping trip includes a visit to a vault."),
            (2001, "The Lord of the Rings: The Fellowship of the Ring", "A birthday party ends in a disappearance. Years of research convince a wizard that the host left behind a very dangerous heirloom."),
            (2003, "Pirates of the Caribbean: The Curse of the Black Pearl", "A young woman gives a false surname to protect herself. It convinces her captors that she is precisely the person they need."),
            (2010, "Alice in Wonderland", "A public marriage proposal is interrupted by a glimpse of a familiar animal. The reluctant guest of honor follows it underground."),
            (2019, "Aladdin", "A street thief posing as royalty arrives with an extravagant parade but nearly spoils the deception by offering to buy a princess."),
            (2019, "Jumanji: The Next Level", "Friends return to a dangerous game to retrieve a missing player. Two elderly men are swept along and end up in unfamiliar bodies."),
            (2023, "Barbie", "A sudden change in posture sends an impeccably dressed woman to find the person responsible for her troubles in the real world."),
            (2023, "The Super Mario Bros. Movie", "Two tradesmen investigating a flood beneath Brooklyn get separated in transit. A princess puts one through an obstacle course."),
            (2025, "A Minecraft Movie", "A mysterious object from a storage auction transports four strangers to a place where they must build shelter before nightfall.")
        ])
    ].flatMap { $0 }
}
