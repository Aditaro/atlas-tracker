#include <android/log.h>
#include <jni.h>
#include <pthread.h>
#include <unistd.h>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <vector>

namespace node { int Start(int argc, char* argv[]); }

// Node prints to stdout/stderr, which Android discards; send them to the system log.
static void* pump(void* arg) {
  FILE* in = fdopen(static_cast<int>(reinterpret_cast<intptr_t>(arg)), "r");
  char line[1024];
  while (fgets(line, sizeof line, in)) __android_log_write(ANDROID_LOG_INFO, "atlas-node", line);
  return nullptr;
}

static std::string text(JNIEnv* env, jstring s) {
  const char* c = env->GetStringUTFChars(s, nullptr);
  std::string out(c);
  env->ReleaseStringUTFChars(s, c);
  return out;
}

// Blocks for the life of the process. Node can only be started once per process.
extern "C" JNIEXPORT jint JNICALL Java_app_atlas_Server_run(JNIEnv* env, jobject, jobjectArray args, jobjectArray vars) {
  int fds[2];
  if (pipe(fds) == 0) {
    dup2(fds[1], STDOUT_FILENO);
    dup2(fds[1], STDERR_FILENO);
    pthread_t t;
    pthread_create(&t, nullptr, pump, reinterpret_cast<void*>(static_cast<intptr_t>(fds[0])));
    pthread_detach(t);
  }
  for (jsize i = 0; i + 1 < env->GetArrayLength(vars); i += 2)
    setenv(text(env, static_cast<jstring>(env->GetObjectArrayElement(vars, i))).c_str(),
           text(env, static_cast<jstring>(env->GetObjectArrayElement(vars, i + 1))).c_str(), 1);

  // libuv requires all arguments in one contiguous block.
  std::string block;
  std::vector<size_t> at;
  for (jsize i = 0; i < env->GetArrayLength(args); i++) {
    at.push_back(block.size());
    block += text(env, static_cast<jstring>(env->GetObjectArrayElement(args, i)));
    block.push_back('\0');
  }
  std::vector<char*> argv;
  for (size_t offset : at) argv.push_back(&block[offset]);
  argv.push_back(nullptr);
  return node::Start(static_cast<int>(at.size()), argv.data());
}
