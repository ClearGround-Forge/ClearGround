# Video script

About two minutes at a calm pace. The figures come from the live API on 26 December 2026.
Check them against the screen before recording, and say what the screen says.

## Before you record

- Use a version that has the report downloads, the satellite photo and the Open in Maps links.
- Use a 1920 × 1080 browser window, dark theme, with bookmarks and notifications hidden.
- In Models, pick **Small model**. In Settings, set areas to km².
- Run each event once so the server is awake, then reload so the page starts empty.

## The script

### 1. The problem (0:00–0:15)

**Show:** the landing page, then open the dashboard.

> After a flood or a wildfire, satellites can show what happened. But a picture doesn't tell a
> response team where to go first. ClearGround turns that picture into a list of places to check.

### 2. Run it (0:15–0:35)

**Show:** Overview, with Thessaly Floods open. Click **Run analysis** and let the animation finish.

> This is Thessaly, in Greece, after Storm Daniel in 2023. We compare a satellite image from before
> the flood with one from after. ClearGround finds almost 18 square kilometres of new flooding,
> and sorts it by what's on the ground.

### 3. The map (0:35–1:00)

**Show:** Map. Turn **Satellite photo** on, pause, then turn it off. Click a red Highway square.

> Here is the real satellite photo, and here is our analysis on top. Each square is 640 metres
> wide. The colour is the land type, and a bigger square means more of it was hit. Click one, and
> you see how much was flooded, how sure the model is, and a link to open the place in Maps.

### 4. What to do first (1:00–1:25)

**Show:** Reports. Scroll to **Check these places first**, then point at the download buttons.

> The report puts homes, industry and roads first, then farmland. These are the first five places to
> check, with coordinates. You can save it as a PDF, or download the data for a spreadsheet or
> mapping software. Areas hidden by cloud are marked as not checked, never as safe.

### 5. Ask a question (1:25–1:38)

**Show:** click **Ask**, then **What should we check first?** Wait for the answer.

> You can also just ask. The answer is based on the numbers from this analysis.

### 6. How it works (1:38–1:58)

**Show:** Models, with both results loaded.

> The images come from Sentinel-2. Changes in the light they record show water and burned
> ground, and a neural network names the land type. We shrank that model to a quarter of its size. It runs
> about 1.8 times faster on an ordinary two-core server, with almost the same test accuracy.

### 7. Close (1:58–2:10)

**Show:** Events, with both events already run.

> It works for wildfires too, like Pacific Palisades in 2025. ClearGround doesn't replace people
> on the ground. It helps them decide where to look first.

## If you need it shorter

Cut part 5 first, then the last two sentences of part 6.

## Numbers behind the script

| What | Figure |
| --- | --- |
| Thessaly, flooded | 17.9 km² of 146 km² checked (12%) |
| Thessaly, high urgency | Highway 2.8 km², Industrial 0.1 km² (small model) |
| Thessaly, under cloud | 0.7 km² |
| Palisades, burned | 42.6 km² |
| Model file | 44.72 MB full, 11.3 MB small |
| Speed per tile | 2.851 ms full, 1.572 ms small (1.81×) |
| EuroSAT test accuracy | 98.74% full, 98.56% small |

Speed, size and accuracy are from [`BENCHMARK_LOG.md`](BENCHMARK_LOG.md). The live run on the
Models page changes a little each time, so its speedup may not say exactly 1.8.

## Be careful with these

- **Don't call it real time.** Both events are in the past and their satellite data is prepared in
  advance. Only the land type model runs live.
- **Don't say 98% accurate at finding damage.** That score is for naming land types in a standard
  test set. We haven't measured the flood and burn areas against ground surveys.
- **Don't lead with Palisades.** The model was unsure of the land type for 29.1 of its 42.6 km².
  If someone asks, say so: the app labels those places Uncertain instead of guessing.
- **Don't say it finds damaged buildings or closed roads.** It finds water and burned ground, and
  the main land type of each square.
- **Don't read the chat answer word for word.** The wording changes each time.
