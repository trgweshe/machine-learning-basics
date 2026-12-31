// Convolution kernel for the move-prediction network. Channels last, co is fixed at 48.
// clang --target=wasm32 -O3 -msimd128 -mbulk-memory -nostdlib -Wl,--no-entry -Wl,--export=conv -Wl,--export=__heap_base -o conv.wasm conv.c
#include <wasm_simd128.h>
void conv(const float *in, float *out, const float *w, const float *bias, int ci, int co, int k, int n) {
  int r = k >> 1; co = 48;
  for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
    v128_t acc[12];
    #pragma unroll
    for (int i = 0; i < 12; i++) acc[i] = wasm_v128_load(bias + i * 4);
    for (int dy = -r; dy <= r; dy++) {
      int yy = y + dy; if (yy < 0 || yy >= n) continue;
      for (int dx = -r; dx <= r; dx++) {
        int xx = x + dx; if (xx < 0 || xx >= n) continue;
        const float *a = in + (yy * n + xx) * ci, *ww = w + ((dy + r) * k + dx + r) * ci * co;
        for (int c = 0; c < ci; c++, ww += co) {
          float v = a[c]; if (v == 0.0f) continue;   // activations are sparse after ReLU
          v128_t s = wasm_f32x4_splat(v);
          #pragma unroll
    for (int i = 0; i < 12; i++) acc[i] = wasm_f32x4_add(acc[i], wasm_f32x4_mul(s, wasm_v128_load(ww + i * 4)));
        }
      }
    }
    float *o = out + (y * n + x) * co;
    #pragma unroll
    for (int i = 0; i < 12; i++) wasm_v128_store(o + i * 4, acc[i]);
  }
}
