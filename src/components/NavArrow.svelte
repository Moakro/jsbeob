<script lang="ts">
  // 반투명 원형 ‹ › 단추 — 사진 크게 보기(ImageViewer)와 앨범 가로 줄(AlbumRow)이 같이 쓴다 (2026-12-06 오너: 같은 부품·같은 모양).
  // 부모(position: relative)의 세로 가운데, 왼쪽(prev)·오른쪽(next) 끝에 겹친다.
  let { dir, label, onclick }: { dir: "prev" | "next"; label: string; onclick: () => void } = $props();
</script>

<button type="button" class="nav-arrow {dir}" aria-label={label} {onclick}>{dir === "prev" ? "‹" : "›"}</button>

<style>
  .nav-arrow {
    position: absolute;
    z-index: 1;
    top: 50%;
    transform: translateY(-50%);
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 0;
    background: #ffffff2e;
    color: #fff;
    font-size: 1.6rem;
    cursor: pointer;
  }
  .prev {
    left: 6px;
  }
  .next {
    right: 6px;
  }
</style>
