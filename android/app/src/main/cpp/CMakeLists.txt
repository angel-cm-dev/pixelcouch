cmake_minimum_required(VERSION 3.22)
project(pixelcouch C CXX)
set(CMAKE_CXX_STANDARD 17)

set(S ${CMAKE_CURRENT_SOURCE_DIR}/snes9x)
set(CORE filter/snes_ntsc.c apu/apu.cpp apu/bapu/dsp/sdsp.cpp apu/bapu/smp/smp.cpp apu/bapu/smp/smp_state.cpp)
foreach(f bsx c4 c4emu cheats cheats2 clip conffile controls cpu cpuexec cpuops crosshairs dma dsp dsp1 dsp2 dsp3 dsp4
        fxinst fxemu gfx globals memmap obc1 msu1 ppu stream sa1 sa1cpu screenshot sdd1 sdd1emu seta seta010 seta011
        seta018 snapshot snes9x spc7110 srtc tile tileimpl-n1x1 tileimpl-n2x1 tileimpl-h2x1 sha256 bml movie fscompat
        libretro/libretro)
    list(APPEND CORE ${f}.cpp)
endforeach()
list(TRANSFORM CORE PREPEND ${S}/)

add_library(pixelcouch SHARED engine.cpp ${CORE})
target_include_directories(pixelcouch PRIVATE ${S} ${S}/libretro ${S}/apu ${S}/apu/bapu)
target_compile_definitions(pixelcouch PRIVATE __LIBRETRO__ HAVE_STRINGS_H RIGHTSHIFT_IS_SAR ALLOW_CPU_OVERCLOCK NDEBUG)
# Full speed even in debug builds: an unoptimised emulator is unusable.
target_compile_options(pixelcouch PRIVATE -O3 -flto -fvisibility=hidden -ffunction-sections -fdata-sections -fno-strict-aliasing -w)
target_link_options(pixelcouch PRIVATE -flto -O3 -Wl,--gc-sections -Wl,-z,max-page-size=16384)
target_link_libraries(pixelcouch EGL GLESv3 aaudio log)
