# The 19×19 move-prediction network

`js/data-net.js` holds the weights of a small convolutional network (about 228,000 parameters, 8-bit). It proposes moves on 19×19; the search in `js/engine.js` checks them with playouts. It runs in a WebAssembly kernel embedded in `engine.js`, with a plain JavaScript fallback.

Training data: 9,448 positions from games generated for this app and labelled by KataGo's move probabilities, plus 7,374 moves from 34 professional and professional-level game records. On held-out positions its first choice is KataGo's first choice 39% of the time, and that move is in its top three 65% of the time.

To retrain:

1. `KATAGO_DIR=… KATAGO_MODEL=… node generate.js 2700 games.jsonl` plays and labels games. It expects `katago` and an analysis config named `gen.cfg` in that folder.
2. `node prepare.js teacher.bin games.jsonl` turns them into training records.
3. `python train.py 16 14 48 5 net.pt teacher.bin` trains for 14 minutes on a CPU (needs PyTorch).
4. `python export.py net.pt ../../js/data-net.js` writes the weights.

`node match.js ../../js/engine.js 4 1000 10 1` plays four games against GNU Go at level 10. Set `NET` to the full path of `data-net.js`, otherwise the older search plays. `conv.c` is the source of the WebAssembly kernel; its build command is in the file.
