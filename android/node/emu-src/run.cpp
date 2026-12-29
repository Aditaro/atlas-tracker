// Stands in for the app: starts Node the way android/app/src/main/cpp/atlas.cpp does.
namespace node { int Start(int argc, char* argv[]); }
int main(int argc, char** argv) { return node::Start(argc, argv); }
