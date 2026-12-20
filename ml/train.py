import json
import os
import random
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision import models

# 1. Config & Contract Spec

SEED = 42
IMG_SIZE = 64          
BATCH_SIZE = 128
EPOCHS = 20
LR = 3e-4
WEIGHT_DECAY = 1e-4
LABEL_SMOOTHING = 0.05

OUT_DIR = Path("/kaggle/working/artifacts")
OUT_DIR.mkdir(parents=True, exist_ok=True)

CLASSES_10 = [
    "AnnualCrop",
    "Forest",
    "HerbaceousVegetation",
    "Highway",
    "Industrial",
    "Pasture",
    "PermanentCrop",
    "Residential",
    "River",
    "SeaLake",
]

# Frozen API Contract v1: 10 -> 7 EuroSAT class folding
CLASSES_7 = [
    "Residential",
    "Industrial",
    "Highway",
    "AnnualCrop",
    "Pasture",
    "Forest",
    "River",
]

FOLD_MAP = {
    "Residential": "Residential",
    "Industrial": "Industrial",
    "Highway": "Highway",
    "AnnualCrop": "AnnualCrop",
    "PermanentCrop": "AnnualCrop",
    "Pasture": "Pasture",
    "HerbaceousVegetation": "Pasture",
    "Forest": "Forest",
    "River": "River",
    "SeaLake": "River",
}

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)



# 2. Helpers

def seed_everything(seed: int = 42) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)


def find_eurosat_root() -> Path:
    preferred = Path("/kaggle/input/datasets/waseemalastal/eurosat-rgb-dataset/EuroSAT_RGB")
    if preferred.is_dir() and all((preferred / c).is_dir() for c in CLASSES_10):
        return preferred

    for root, dirs, _ in os.walk("/kaggle/input"):
        if set(CLASSES_10).issubset(set(dirs)):
            return Path(root)
    raise FileNotFoundError("Could not locate EuroSAT_RGB folder containing all 10 class directories.")


def build_stratified_splits(root: Path, seed: int = 42):
    rng = random.Random(seed)
    train_items, val_items, test_items = [], [], []

    for c_idx, c_name in enumerate(CLASSES_10):
        files = sorted(
            p for p in (root / c_name).iterdir()
            if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".tif", ".tiff"}
        )
        rng.shuffle(files)
        n = len(files)
        n_train = int(round(n * 0.80))
        n_val = int(round(n * 0.10))

        rel_files = [f"{c_name}/{p.name}" for p in files]
        for rel in rel_files[:n_train]:
            train_items.append({"rel_path": rel, "label10": c_idx, "class10": c_name})
        for rel in rel_files[n_train : n_train + n_val]:
            val_items.append({"rel_path": rel, "label10": c_idx, "class10": c_name})
        for rel in rel_files[n_train + n_val :]:
            test_items.append({"rel_path": rel, "label10": c_idx, "class10": c_name})

    rng.shuffle(train_items)
    rng.shuffle(val_items)
    rng.shuffle(test_items)
    return train_items, val_items, test_items


def preload_images(root: Path, items: list[dict], img_size: int) -> np.ndarray:
    n = len(items)
    arr = np.empty((n, img_size, img_size, 3), dtype=np.uint8)

    def _read_one(i: int):
        path = root / items[i]["rel_path"]
        with Image.open(path) as img:
            img = img.convert("RGB")
            if img.size != (img_size, img_size):
                img = img.resize((img_size, img_size), Image.BILINEAR)
            arr[i] = np.asarray(img, dtype=np.uint8)

    with ThreadPoolExecutor(max_workers=8) as ex:
        for done, _ in enumerate(ex.map(_read_one, range(n)), start=1):
            if done % 5000 == 0 or done == n:
                print(f"  Loaded {done}/{n} images into RAM...", flush=True)
    return arr


class EuroSATMemoryDataset(Dataset):
    def __init__(self, images: np.ndarray, labels: list[int], train: bool = False):
        self.images = images
        self.labels = labels
        self.train = train
        self.mean = torch.tensor(IMAGENET_MEAN, dtype=torch.float32).view(3, 1, 1)
        self.std = torch.tensor(IMAGENET_STD, dtype=torch.float32).view(3, 1, 1)

    def __len__(self) -> int:
        return len(self.labels)

    def __getitem__(self, idx: int):
        x = torch.from_numpy(self.images[idx]).permute(2, 0, 1).float().div_(255.0)
        if self.train:
            if random.random() < 0.5:
                x = torch.flip(x, dims=[2])
            if random.random() < 0.5:
                x = torch.flip(x, dims=[1])
            k = random.randint(0, 3)
            if k:
                x = torch.rot90(x, k, dims=[1, 2])
        x = (x - self.mean) / self.std
        return x, self.labels[idx]


def make_fold_tensors(device: torch.device):
    c7_to_idx = {c: i for i, c in enumerate(CLASSES_7)}
    fold_idx = [c7_to_idx[FOLD_MAP[c10]] for c10 in CLASSES_10]
    fold_mat = torch.zeros((10, 7), dtype=torch.float32)
    for i10, i7 in enumerate(fold_idx):
        fold_mat[i10, i7] = 1.0
    return fold_mat.to(device), torch.tensor(fold_idx, dtype=torch.long, device=device)


@torch.no_grad()
def evaluate(model, loader, device, fold_mat, fold_idx_t, criterion):
    model.eval()
    total_loss = 0.0
    total_n = 0
    correct10 = 0
    correct7 = 0
    cm7 = np.zeros((7, 7), dtype=np.int64)

    for x, y in loader:
        x = x.to(device)
        y = y.to(device)
        logits = model(x)
        loss = criterion(logits, y)

        bs = y.size(0)
        total_loss += loss.item() * bs
        total_n += bs

        probs10 = torch.softmax(logits, dim=1)
        probs7 = probs10 @ fold_mat

        pred10 = probs10.argmax(dim=1)
        pred7 = probs7.argmax(dim=1)
        y7 = fold_idx_t[y]

        correct10 += (pred10 == y).sum().item()
        correct7 += (pred7 == y7).sum().item()

        for t, p in zip(y7.cpu().numpy(), pred7.cpu().numpy()):
            cm7[t, p] += 1

    per_class_f1 = {}
    f1_vals = []
    for c_idx, c_name in enumerate(CLASSES_7):
        tp = cm7[c_idx, c_idx]
        fp = cm7[:, c_idx].sum() - tp
        fn = cm7[c_idx, :].sum() - tp
        denom = 2 * tp + fp + fn
        f1 = float((2 * tp) / denom) if denom > 0 else 0.0
        per_class_f1[c_name] = round(f1, 4)
        f1_vals.append(f1)

    return {
        "loss": round(total_loss / total_n, 4),
        "acc10": correct10 / total_n,
        "acc7": correct7 / total_n,
        "macro_f1_7": float(np.mean(f1_vals)),
        "per_class_f1_7": per_class_f1,
    }


# 3. Main Training Pipeline

def main():
    t0 = time.time()
    seed_everything(SEED)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Device: {device} | PyTorch: {torch.__version__}", flush=True)

    root = find_eurosat_root()
    print(f"EuroSAT root: {root}", flush=True)

    train_items, val_items, test_items = build_stratified_splits(root, SEED)
    total_imgs = len(train_items) + len(val_items) + len(test_items)
    print(f"Total images found: {total_imgs}", flush=True)

    splits_payload = {
        "seed": SEED,
        "img_size": IMG_SIZE,
        "classes_10": CLASSES_10,
        "classes_7": CLASSES_7,
        "fold_map": FOLD_MAP,
        "train": train_items,
        "val": val_items,
        "test": test_items,
    }
    with open(OUT_DIR / "splits.json", "w") as f:
        json.dump(splits_payload, f, indent=2)
    print(
        f"Saved splits.json -> train={len(train_items)}, val={len(val_items)}, test={len(test_items)}",
        flush=True,
    )

    print("Preloading dataset into RAM (runs once)...", flush=True)
    t_load = time.time()
    all_items = train_items + val_items + test_items
    all_images = preload_images(root, all_items, IMG_SIZE)
    n_tr, n_va = len(train_items), len(val_items)
    train_imgs = all_images[:n_tr]
    val_imgs = all_images[n_tr : n_tr + n_va]
    test_imgs = all_images[n_tr + n_va :]
    print(f"Preload finished in {time.time() - t_load:.1f}s", flush=True)

    train_ds = EuroSATMemoryDataset(train_imgs, [it["label10"] for it in train_items], train=True)
    val_ds = EuroSATMemoryDataset(val_imgs, [it["label10"] for it in val_items], train=False)
    test_ds = EuroSATMemoryDataset(test_imgs, [it["label10"] for it in test_items], train=False)

    train_loader = DataLoader(train_ds, batch_size=BATCH_SIZE, shuffle=True, num_workers=0, pin_memory=False)
    val_loader = DataLoader(val_ds, batch_size=BATCH_SIZE, shuffle=False, num_workers=0, pin_memory=False)
    test_loader = DataLoader(test_ds, batch_size=BATCH_SIZE, shuffle=False, num_workers=0, pin_memory=False)

    model = models.resnet18(weights=models.ResNet18_Weights.IMAGENET1K_V1)
    model.fc = nn.Linear(model.fc.in_features, len(CLASSES_10))
    model = model.to(device)

    criterion = nn.CrossEntropyLoss(label_smoothing=LABEL_SMOOTHING)
    eval_criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.AdamW(model.parameters(), lr=LR, weight_decay=WEIGHT_DECAY)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=EPOCHS, eta_min=1e-6)
    scaler = torch.amp.GradScaler("cuda", enabled=(device.type == "cuda"))

    fold_mat, fold_idx_t = make_fold_tensors(device)
    best_score = -1.0
    best_path = OUT_DIR / "best_resnet18.pt"
    history = []

    print("\nStarting training...", flush=True)
    for epoch in range(1, EPOCHS + 1):
        ep_t0 = time.time()
        model.train()
        running_loss = 0.0
        seen = 0

        for x, y in train_loader:
            x = x.to(device)
            y = y.to(device)
            optimizer.zero_grad(set_to_none=True)

            with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                logits = model(x)
                loss = criterion(logits, y)

            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()

            bs = y.size(0)
            running_loss += loss.item() * bs
            seen += bs

        scheduler.step()
        train_loss = running_loss / seen
        val_metrics = evaluate(model, val_loader, device, fold_mat, fold_idx_t, eval_criterion)
        ep_sec = time.time() - ep_t0

        row = {
            "epoch": epoch,
            "train_loss": round(train_loss, 4),
            "val_loss": val_metrics["loss"],
            "val_acc10": round(val_metrics["acc10"], 4),
            "val_acc7": round(val_metrics["acc7"], 4),
            "val_macro_f1_7": round(val_metrics["macro_f1_7"], 4),
            "sec": round(ep_sec, 1),
        }
        history.append(row)

        marker = ""
        score = val_metrics["macro_f1_7"]
        if score > best_score:
            best_score = score
            marker = " *"
            torch.save(
                {
                    "epoch": epoch,
                    "model_state_dict": model.state_dict(),
                    "val_metrics": val_metrics,
                    "classes_10": CLASSES_10,
                    "classes_7": CLASSES_7,
                    "fold_map": FOLD_MAP,
                    "img_size": IMG_SIZE,
                    "norm_mean": IMAGENET_MEAN,
                    "norm_std": IMAGENET_STD,
                },
                best_path,
            )

        print(
            f"Epoch {epoch:02d}/{EPOCHS} | train_loss={train_loss:.4f} | "
            f"val_acc10={val_metrics['acc10']*100:.2f}% | "
            f"val_acc7={val_metrics['acc7']*100:.2f}% | "
            f"val_f1_7={val_metrics['macro_f1_7']:.4f} | {ep_sec:.1f}s{marker}",
            flush=True,
        )

    ckpt = torch.load(best_path, map_location=device, weights_only=False)
    model.load_state_dict(ckpt["model_state_dict"])
    test_metrics = evaluate(model, test_loader, device, fold_mat, fold_idx_t, eval_criterion)
    elapsed_min = (time.time() - t0) / 60.0

    summary = {
        "best_epoch": ckpt["epoch"],
        "train_minutes": round(elapsed_min, 2),
        "val_best": ckpt["val_metrics"],
        "test": test_metrics,
        "history": history,
    }
    with open(OUT_DIR / "train_metrics.json", "w") as f:
        json.dump(summary, f, indent=2)

    print("\n=== DONE ===", flush=True)
    print(f"Time: {elapsed_min:.2f} min | Best epoch: {ckpt['epoch']}", flush=True)
    print(
        f"TEST -> 10-class acc: {test_metrics['acc10']*100:.2f}% | "
        f"7-class folded acc: {test_metrics['acc7']*100:.2f}% | "
        f"7-class macro-F1: {test_metrics['macro_f1_7']:.4f}",
        flush=True,
    )
    print(f"Per-class 7-class F1: {test_metrics['per_class_f1_7']}", flush=True)
    print(f"Saved artifacts in: {OUT_DIR}", flush=True)


if __name__ == "__main__":
    main()