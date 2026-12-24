LOCAL_PATH := $(call my-dir)

include $(CLEAR_VARS)
LOCAL_MODULE := node
LOCAL_SRC_FILES := ../../../libs/arm64-v8a/libnode.so
include $(PREBUILT_SHARED_LIBRARY)

include $(CLEAR_VARS)
LOCAL_MODULE := atlas
LOCAL_SRC_FILES := atlas.cpp
LOCAL_SHARED_LIBRARIES := node
LOCAL_LDLIBS := -llog
include $(BUILD_SHARED_LIBRARY)
