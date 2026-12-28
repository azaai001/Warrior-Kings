# Warrior-Kings

Warrior-Kings is a Benin Kingdom game built on this Unreal Engine 5.3 Lyra project. The design is in `Docs/WARRIOR_KINGS_DESIGN.md`.

The first playable slice opens on a Warrior-Kings title. You play as Asoro and defend Benin City after the kingdom refuses a British treaty. A small first wave comes to the gate, then a stronger second wave. Asoro and the allied Benin warriors use the approved animated warrior model. Asoro starts with the ada and can switch to an old rifle or a bow. Some allied warriors carry the rifle or the bow. During the treaty scene Asoro holds the ceremonial eben, then draws the ada when the defence begins. The city, invaders, and masks are still placeholder shapes. If the animated files are missing, the game tries the earlier static warrior, then the blockout shapes.

Package and stream the game with the existing Windows scripts in `PIXEL_STREAMING.md`. The packaged program is still `LyraGame`, and the Pixel Streaming plugin is unchanged.

Controls in the slice: WASD to move, hold Left Shift to sprint, double-tap and hold Left Shift for a tactical sprint, mouse to look, left mouse to use the equipped weapon, 1 for the ada, 2 for the rifle, 3 for the bow, mouse wheel to cycle weapons, E to pick up a mask, Q to vanish while holding a mask, F to pause enemy firing for 5 seconds while holding the Idia mask, H to sound the war horn, Enter to advance the title and treaty scene, and R to stand again after the defence ends. The current weapon is shown on screen. The war horn rallies a small group of Benin warriors to fight beside Asoro. It then needs 12 seconds before it can be sounded again.

This slice has not been compiled or play-tested in this repository yet. Packaging on the Windows PC is the first real build.

# Lyra
Lyra Starter Game is a new sample gameplay project released with UE5. This starter game is being built alongside Unreal Engine development; it will be a living project that will continue to be upgraded in future releases to demonstrate our latest best practices for making games in UE5. While the feature set being released is just a core base, this game is still intended to be an excellent starting point for game developers to create new projects, as well as a hands-on learning resource. Lyra Starter Game will take over the role that ShooterGame served in UE4, but it is much more than a 1:1 replacement: it demonstrates scalability from mobile to high-end PC and cross-play multiplayer using Epic Online Services (EOS), and features a choice of two different game modes: Expanse (team deathmatch) and Convolution (control point). 

The Lyra Starter Game also reveals our new UE5 Mannequins, Manny and Quinn, as playable characters. These Mannequins share the same core skeleton hierarchy as the MetaHumans, with a compatible animation system.

UE-Only Content - Licensed for Use Only with Unreal Engine-based Products
