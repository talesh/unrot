# Unrot

A collection of tools to work like the algorithm against the algorithm.

| Part | What it is | Status |
|---|---|---|
| [Dread turn-off for Apple TV](#part-1-dread-turn-off-for-apple-tv) | Escalating bedtime notices over whatever is playing, then the TV goes off and stays off | Built, in daily use |
| [Shorts Rot for Chrome](#part-2-shorts-rot-for-chrome) | A Chrome extension that makes YouTube Shorts look and sound worse with each one you watch | Built |

## The idea

Recommendation feeds do not hold attention by force. They hold it with a set
of small, repeatable patterns: remove every natural stopping point, keep
each next step free, vary the stimulus so you never tune it out, and never
ask for one large decision when a hundred small ones will do.

The usual defence is a block: a timer, a filter, an app limit. A block is
one large decision, enforced at one moment, against a system that is made
of many small ones. I think that mismatch is why blocks fail for me. The
block arrives when I am most absorbed, it takes something away, and I am
the administrator who can turn it off.

unrot takes the other approach. It uses the same patterns as the feed and
points them at stopping. It does not remove the content. It makes carrying
on cost a little more each minute, until stopping is the easier option.

The two parts apply this to two different problems. On the TV, the problem
is the time: one more episode, late in the evening. In the browser, the
problem is the quantity: one more Short, at any time of day. So Part 1
counts minutes to a deadline, and Part 2 counts Shorts.

This is a design argument and one household's experience. It is not a study.

---

# Part 1: Dread turn-off for Apple TV

![Calm notice](apple-tv-dread-turnoff/examples/calm.png)

## What it does

From one hour before bedtime, a notice appears in the corner of the TV, over
whatever is playing, without pausing it. There are eleven notices. They
start polite and far apart. They end rude and one minute apart. Then the
Apple TV goes to sleep, and the TV goes off with it.

| Time | Level | Notice |
|---|---|---|
| 19:30 | calm | Evening. Bed at 8:30. / Finish this one. Nothing new. |
| 19:45 | calm | Friendly reminder: / the next episode is a trap. |
| 20:00 | calm | 30 minutes left. / Autoplay is not your friend. |
| 20:15 | warn | 15 minutes. / I am being very patient. |
| 20:25 | warn | 5 minutes. / I have noticed you are still here. |
| 20:30 | warn | It is 8:30. That was the deal. / Wrap. It. Up. |
| 20:35 | urgent | Past bedtime. / At 8:40, I take the TV. |
| 20:36 | urgent | 4 minutes. / This is not a drill. |
| 20:37 | urgent | 3 minutes. / The TV has stopped asking. |
| 20:38 | urgent | 2 minutes. / Last chance to leave with dignity. |
| 20:39 | urgent | 1 minute. / Save your place. Say goodbye. |
| 20:40 | | The Apple TV sleeps. |
| 20:40 to 05:00 | urgent | Waking it shows "Nice try. / Going dark in 60 seconds." Then it sleeps again. |

Notices appear only while the Apple TV is awake. If the TV is already off,
nothing happens.

The notice changes as the hour goes on. The colour goes from blue to amber
to red. The background is a generated contour map that gets denser and
starts to glitch. No two notices look the same.

![Warn notice](apple-tv-dread-turnoff/examples/warn.png)
![Urgent notice](apple-tv-dread-turnoff/examples/urgent.png)

## What it tries to achieve

The goal is not less TV. TV at 18:00 is fine. The goal is a landing: the
evening ends at a chosen time, on a finished episode, without a fight.

The hard cut-off at 20:40 is the backstop, not the product. The product is
the hour before it. If the design works, I have turned the TV off myself
before the last notice, and the cut-off never fires.

That is where the name comes from. The cost of staying up is normally paid
the next morning, where it cannot influence the decision. This moves the
cost into the evening and spreads it over an hour. It is difficult to stay
absorbed in a programme while a deadline you set for yourself counts down
in the corner of the screen.

## Why I think this works better than a block

**A block has one decision point. This has eleven.**
A block asks for all of the self-control at one moment: the moment it
fires. I only need to override it once to lose the night. Each notice here
is a separate, cheap chance to stop. The feed keeps me with many small
nudges and no large ones. This does the same in the other direction.

**A block fires at the worst time.**
A screen-time limit interrupts in the middle of something. That leaves the
episode unfinished, which is the strongest reason to turn the TV back on.
The first notice here comes an hour early and says what to do with the
hour: finish this one, start nothing new. When the cut-off comes, there is
nothing left open.

**A block takes something away. This takes nothing away until the end.**
Taking something away from an adult gets resistance, and I am both the
adult and the administrator. For the first 70 minutes nothing here is
removed. The programme keeps playing. It only becomes less pleasant to
watch. There is nothing to override, because nothing is blocked.

**A block is the same every time. This is not.**
A fixed warning is soon ignored. Feeds prevent that with
novelty, and this does too: eleven different messages, three visual levels,
and a background generated fresh for each notice.

**A block is all or nothing. This is aimed.**
A content filter or a daily limit is on all day and catches the uses I have
no problem with. This does nothing before 19:30.

**The threat is real.**
Dread works only if the deadline is kept. The cut-off has no skip button.
After it, the TV can be turned on, but it shows one notice and goes off 60
seconds later, every time, until 05:00. The only way out is to open Home
Assistant and edit the automation, which is a decision made on purpose. Most of what a feed does is make the next step free. This makes
the next step after bedtime cost more than it is worth.

### The patterns, turned around

| What the feed does | What this does |
|---|---|
| Removes stopping points (autoplay, endless scroll) | Puts eleven stopping points back |
| Never asks for a big decision, only the next small one | Never demands a stop until the end, only reminds |
| Stays in the flow of what you are watching | Appears over the programme without pausing it |
| Varies the stimulus so you do not tune it out | New message, new colour, new generated background each time |
| Speaks in a personal voice | The notices are written by me, earlier, to me, later |
| Uses countdowns and urgency to push a decision | Uses a real countdown, one notice a minute for the last five |
| Makes continuing free and stopping effortful | Makes continuing cost more each minute, and makes restarting after the cut-off useless |
| Does not offer you an off switch for itself | No skip button |

## Limits

- This is for a TV that you control, for yourself. It is a commitment that I
  made with myself. It is not a parental control and it is not a way to
  manage another adult.
- It controls one Apple TV. A phone on the sofa is not covered.
- I have not measured anything. I have no data on sleep or watch time.
- A rule with no exceptions has a cost. Film nights and guests get the same
  treatment. A "skip tonight" switch that resets itself is a reasonable
  addition. I have not built it, on purpose.

---

## How it works

tvOS gives third-party apps no method to draw over another app. Apple's own
HomeKit camera notifications are the exception. When a HomeKit camera
reports activity, the Apple TV shows the camera picture in a corner, over
whatever is playing, and playback continues.

So the notice is an image, the image pretends to be a camera, and a fake
motion sensor tells HomeKit that the camera saw something.

```
time trigger
  └─ script.bedtime_notify(message, level)
       ├─ shell_command.bedtime_render
       │     └─ render.py writes /config/www/bedtime/notice.png
       └─ input_boolean.bedtime_trigger   off → on → off
             └─ binary_sensor.bedtime_motion   (template, class "motion")
                   └─ HomeKit Bridge, accessory mode
                         camera.bedtime_notice + linked motion sensor
                         └─ Apple Home
                               └─ pop-up on the Apple TV
```

The cut-off is simpler. The Home Assistant Apple TV integration turns the
Apple TV off. If HDMI-CEC is on, the TV follows.

This trick is not mine. The Home Assistant community has used fake HomeKit
cameras to put images on an Apple TV for years. See
[Notifications to HomeKit (show on AppleTV)](https://community.home-assistant.io/t/notifications-to-homekit-show-on-appletv/343501).
That thread is also the source of the motion-sensor-not-doorbell choice.

## Build it

### What you need

- Home Assistant, with access to its `/config` folder (the File editor or
  Studio Code Server add-on is enough).
- An Apple TV, in the same Apple Home as your iPhone, on the same network as
  Home Assistant.
- An iPhone or iPad, to pair the fake camera.
- About an hour.

Nothing here needs the internet, a cloud account or extra hardware.

### Files

Everything is in [`apple-tv-dread-turnoff/`](apple-tv-dread-turnoff/).

| File | What it is |
|---|---|
| `render.py` | Draws one notice. Uses only Pillow, which Home Assistant already includes |
| `fonts/` | Inter Display, three weights, with its licence |
| `configuration.yaml` | The two blocks to add to your `configuration.yaml` |
| `script-bedtime-notify.yaml` | The script that shows one notice |
| `automation-bedtime-reminders.yaml` | The schedule and the messages |
| `automation-bedtime-lights-out.yaml` | The cut-off and the enforcement until morning |
| `examples/` | Sample notices |

### Steps

Menu names in Home Assistant and tvOS move between releases. If a path
below does not match, search the settings for the name of the thing.

**1. Connect the Apple TV to Home Assistant.**
Settings > Devices & services > Add integration > Apple TV. The TV shows
PIN codes that expire quickly, so do this with the TV in view. Note the
entity id of the media player it creates. If Home Assistant cannot find the
Apple TV, check that AirPlay is on (tvOS Settings > AirPlay and Apple Home)
and allows devices on the same network.

**2. Copy the renderer.**
Copy `render.py` and the `fonts` folder to `/config/bedtime/` in Home
Assistant. The result is `/config/bedtime/render.py` and
`/config/bedtime/fonts/`.

**3. Add the shell command.**
Add the `shell_command:` block from `configuration.yaml` to your
`configuration.yaml`. Do not add the `homekit:` block yet. Restart Home
Assistant.

**4. Draw the first image.**
Developer tools > Actions. Run `shell_command.bedtime_render` with this
data:

```yaml
message: "Test.|It works."
level: calm
```

This creates `/config/www/bedtime/notice.png`. The camera in the next step
cannot be created until the file exists.

> `/config/www` is served without a login to any device that can reach Home
> Assistant. Do not put private text in a notice.

**5. Create the camera.**
Settings > Devices & services > Add integration > Local file. File path:
`/config/www/bedtime/notice.png`. Rename the entity to
`camera.bedtime_notice`.

**6. Create the switch.**
Settings > Devices & services > Helpers > Create helper > Toggle. Name:
`Bedtime Trigger`. The entity id must be `input_boolean.bedtime_trigger`.

**7. Create the motion sensor.**
Create helper > Template > Template a binary sensor. Name: `Bedtime Motion`.
Device class: Motion. State template:

```jinja
{{ is_state('input_boolean.bedtime_trigger', 'on') }}
```

The entity id must be `binary_sensor.bedtime_motion`.

**8. Publish the camera to HomeKit.**
Add the `homekit:` block from `configuration.yaml`. Restart Home Assistant.
A notification in Home Assistant shows a QR code for "Bedtime notice".

**9. Pair it.**
On the iPhone, on the same network as Home Assistant: Home app > Add
Accessory > scan the QR code > Add Anyway. Put the camera in the same room
as the Apple TV. Set it to stream only. Recording is not necessary.

**10. Turn on notifications for the Apple TV only.**
In the Home app, open the camera's settings and turn on activity
notifications for motion. Then make sure the Apple TV is set to show
notifications for this camera, and that your phones are not. Camera
notifications are set for each device separately. That is the reason this
uses a motion sensor: a doorbell rings on every device in the home.

**11. Create the script.**
Settings > Automations & scenes > Scripts > Create script > Edit in YAML.
Paste `script-bedtime-notify.yaml`. Save. Make sure the entity id is
`script.bedtime_notify`.

**12. Test one notice.**
Play something on the Apple TV. Run `script.bedtime_notify` from Developer
tools > Actions:

```yaml
message: "Test.|Can you read this?"
level: urgent
```

A notice appears on the TV in a few seconds. Do not continue until this
works.

**13. Create the two automations.**
Settings > Automations & scenes > Create automation > Edit in YAML. Paste
`automation-bedtime-reminders.yaml`. Replace
`media_player.living_room_apple_tv` with your entity id from step 1. Change
the times and messages. Save. Do the same with
`automation-bedtime-lights-out.yaml`.

**14. Test the cut-off.**
Temporarily set the cut-off time to two minutes from now. Check that the
Apple TV sleeps. Wake it. Check that "Nice try" appears and that it sleeps
again about 60 seconds later. Set the time back.

### Change the schedule

- In the reminders automation, each trigger has an `id`, and `messages` has
  an entry with the same key. Keep them the same.
- In the lights-out automation, the cut-off time is in two places.
- The three levels are `calm`, `warn` and `urgent`.
- A `|` in a message starts the smaller second line.
- Do not put double quotes in a message. Apostrophes are fine.

### Run the renderer on its own

```
BEDTIME_OUT=./notice.png python3 render.py "Headline|smaller line" urgent 0.9
```

The third argument is the chaos value, from 0 to 1. It sets how dense and
how glitched the background is. Each level has a default. The automations
do not pass it. Passing a value that rises with each notice would make the
background degrade in eleven steps and not three.

## What I learned

- **Do not build on "playing" and "paused".** The first version showed
  notices only while something was playing. On the first night, Home
  Assistant reported the Apple TV as paused while YouTube kept playing, and
  the last five notices and the cut-off were all skipped. The rule is now
  "awake at all": any state except `off`, `standby`, `unavailable` and
  `unknown`.
- **Each pop-up needs the motion sensor to go off, then on.** The script
  does this.
- **Use a 60-second warning after the cut-off, not an instant sleep.** An
  Apple TV that turns off the moment it wakes looks broken.
- **Pairing can break after a major tvOS update.** If control stops, pair
  the Apple TV integration again.
- **Not yet confirmed:** whether tvOS limits the rate of camera notifications
  when they come one minute apart.

---

# Part 2: Shorts Rot for Chrome

## What it does

A Chrome extension that counts the YouTube Shorts you watch each day. The
first five are untouched. From the sixth, each Short looks and sounds worse
than the one before. At 15 it is unpleasant. At 25 it is at its worst and
stays there. The count goes back to zero at midnight, local time.

Five things get worse together:

| Effect | What happens |
|---|---|
| Quality | The player is forced down to 144p, with a blur and loss of colour on top |
| Glitch | Colour split, torn slices, scanlines, and sudden bursts that become more frequent |
| Jitter | The picture shakes, and playback pauses for a moment at random |
| Noise | An animated static layer fades in over the video |
| Audio | The sound is muffled, then distorted, then starts to drop out |

```
severity
1.8 |                 ____ 25   worst, stays here
1.0 |          ___/ 15          unpleasant
    |      __/
0.0 |_____/ 5
       5    10    15    20    25   Shorts today
```

Only Shorts are changed. Normal videos are never touched, and all effects
stop when you leave the Shorts player. A Short counts only if it stays on
screen for 0.8 seconds, so fast skips are not counted.

The extension has no icon, no pop-up and no settings. It asks for one
permission, `storage`, to keep two values: the date and the count. It makes
no network requests.

> **Warning: flashing.** At high counts the glitch bursts flash several
> times a second. Do not use this if you are sensitive to flashing light.

## Why it fits

It is the same move as Part 1. Nothing is blocked. Carrying on is made
worse in small steps, and each step is a chance to stop.

**A Shorts blocker has the same weakness as a TV block.**
Extensions that hide Shorts are one decision, enforced in one place. The
want is not changed, so I disable the extension or open the phone. Hiding
Shorts also removes the one Short that a friend sent, which was never the
problem.

**This goes after the reward, not the access.**
A feed works because the next item might be good, and finding out is free.
Shorts Rot leaves the access open and makes the reward worse. The twentieth
Short is still there. It is 144p, shaking, and sounds like a broken radio.
My reasoning is that a habit which stops paying is easier to drop than a
habit which is forbidden.

**It punishes the binge, not the visit.**
Five clean Shorts a day is the allowance. The cost starts at the sixth and
goes up with each one. The amount that I watch sets the cost, the same way
the amount that I watch sets what the feed shows me next.

**It measures me the way the feed does.**
The feed counts a view by how long I stay on it. So does this. A Short that
I skip in under a second costs nothing.

**It is silent.**
There is no counter, no warning and no message. The feed does not tell me
what it is doing either. The only signal is that the thing I am watching
gets worse, which puts the cost in the same place as the reward.

**There is no hard stop, on purpose.**
Part 1 ends with a cut-off because bedtime is a fixed time. There is no
fixed number of Shorts that is correct, so Part 2 has no cut-off. It only
has a slope.

| What the feed does | What Shorts Rot does |
|---|---|
| Makes the next item free | Makes the next item cost more than the last |
| Counts a view by time on screen | Counts a Short only after 0.8 seconds on screen |
| Changes what you see based on what you watched | Changes how it looks and sounds based on how many you watched |
| Works without telling you | No icon, no counter, no message |
| Rewards at random, so the next one might be good | Degrades without exception, so the next one will be worse |
| Starts fresh every session | Starts fresh every day |

## Install it

The extension is in [`chrome-extension-unwatch/`](chrome-extension-unwatch/).
It is not in the Chrome Web Store.

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the `chrome-extension-unwatch` folder.
4. Open YouTube and watch Shorts.

It works in Chrome and other Chromium browsers. Full steps, a method to set
the count for testing, and troubleshooting are in
[`INSTALL.md`](chrome-extension-unwatch/INSTALL.md). How the code is built
is in the extension's own
[`README.md`](chrome-extension-unwatch/README.md).

To change the allowance or the slope, edit the constants at the top of
`content.js`: `CLEAN_UNTIL` (5), `MAX_FEEL_AT` (15) and `MAX_COUNT` (25).

The logic has a test that runs without a browser:

```
node chrome-extension-unwatch/tests/harness.test.js
```

## Limits

- It covers one browser on one computer. The phone app is not covered.
- It can be turned off on the extensions page. It has no lock.
- It depends on how YouTube builds its page and player. A change at YouTube
  can break it. The forced low resolution is the first thing that will fail.
  The blur is there so that the picture still looks bad when it does.
- The audio effect does not work on every stream. When it fails, the picture
  still degrades.
- As with Part 1, I have not measured anything.

## Credits and licence

- The HomeKit camera method: the Home Assistant community, linked above.
- Fonts: [Inter](https://github.com/rsms/inter) by The Inter Project
  Authors, SIL Open Font License 1.1. The licence text is in
  `apple-tv-dread-turnoff/fonts/`.
- Everything else: GPL-3.0. See [LICENSE](LICENSE).
